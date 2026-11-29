#!/usr/bin/env python3
"""Disposable Linux namespaces, production Tailscale generators, TLS and UDP.

No private endpoint, existing host network, NSS hardware or router is used.
"""
import ipaddress
import json
import os
from pathlib import Path
import shutil
import socket
import struct
import subprocess as sp
import sys
import tempfile
import threading
import time
import uuid


def endpoint(mode, cert=None, key=None):
    import ssl
    def tcp(family, address):
        listener = socket.socket(family, socket.SOCK_STREAM)
        listener.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
        if family == socket.AF_INET6:
            listener.setsockopt(socket.IPPROTO_IPV6, socket.IPV6_V6ONLY, 1)
        if mode == 'proxy':
            listener.setsockopt(socket.SOL_IP if family == socket.AF_INET else socket.IPPROTO_IPV6, 19 if family == socket.AF_INET else 75, 1)
        listener.bind((address, 12345 if mode == 'proxy' else 443))
        listener.listen()
        def handle(client):
            try:
                if mode == 'server':
                    context = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
                    context.load_cert_chain(cert, key)
                    with context.wrap_socket(client, server_side=True) as tls:
                        tls.recv(8192)
                        body = tls.getpeername()[0].encode()
                        tls.sendall(b'HTTP/1.1 200 OK\r\nConnection: close\r\nContent-Length: '+str(len(body)).encode()+b'\r\n\r\n'+body)
                else:
                    upstream = socket.socket(family, socket.SOCK_STREAM)
                    upstream.connect(client.getsockname())
                    def copy(a, b):
                        try:
                            while data := a.recv(65536): b.sendall(data)
                        except OSError: pass
                        try: b.shutdown(socket.SHUT_WR)
                        except OSError: pass
                    worker = threading.Thread(target=copy, args=(client, upstream), daemon=True)
                    worker.start(); copy(upstream, client); worker.join(3)
                    upstream.close()
            except (OSError, ssl.SSLError): pass
            finally: client.close()
        while True:
            client, _ = listener.accept()
            threading.Thread(target=handle, args=(client,), daemon=True).start()
    def udp(family, address):
        listener = socket.socket(family, socket.SOCK_DGRAM)
        if family == socket.AF_INET6: listener.setsockopt(socket.IPPROTO_IPV6, socket.IPV6_V6ONLY, 1)
        if mode == 'proxy':
            listener.setsockopt(socket.SOL_IP if family == socket.AF_INET else socket.IPPROTO_IPV6, 19 if family == socket.AF_INET else 75, 1)
            listener.setsockopt(socket.SOL_IP if family == socket.AF_INET else socket.IPPROTO_IPV6, 20 if family == socket.AF_INET else 74, 1)
        listener.bind((address, 12345 if mode == 'proxy' else 443))
        while True:
            data, ancillary, _, peer = listener.recvmsg(8192, 1024)
            if mode == 'server': listener.sendto(peer[0].encode()+b':'+data, peer); continue
            original = next(value for level, typ, value in ancillary if (level,typ) == ((0,20) if family == socket.AF_INET else (41,74)))
            port = struct.unpack('!H', original[2:4])[0]
            address = socket.inet_ntop(family, original[4:8] if family == socket.AF_INET else original[8:24])
            with socket.socket(family, socket.SOCK_DGRAM) as outgoing:
                outgoing.settimeout(2); outgoing.sendto(data, (address,port)); answer,_=outgoing.recvfrom(8192)
            with socket.socket(family, socket.SOCK_DGRAM) as reply:
                reply.setsockopt(socket.SOL_SOCKET,socket.SO_REUSEADDR,1)
                reply.setsockopt(socket.SOL_IP if family == socket.AF_INET else socket.IPPROTO_IPV6,19 if family == socket.AF_INET else 75,1)
                reply.bind((address,port)); reply.sendto(answer,peer)
    for family, address in [(socket.AF_INET,'0.0.0.0'),(socket.AF_INET6,'::')]:
        threading.Thread(target=tcp,args=(family,address),daemon=True).start()
        threading.Thread(target=udp,args=(family,address),daemon=True).start()
    print('READY',flush=True)
    threading.Event().wait()


def main():
    if len(sys.argv)>1 and sys.argv[1] in ('proxy','server'):
        endpoint(*sys.argv[1:]); return
    binary, helper = map(lambda p:str(Path(p).resolve()),sys.argv[1:3])
    self_path=str(Path(__file__).resolve())
    tag='retest'+str(os.getpid())
    client,router,server=[tag+n for n in ('c','r','s')]
    processes=[]
    def cmd(args, check=True, data=None):
        p=sp.run(args,input=data,text=True,capture_output=True)
        if check and p.returncode: raise RuntimeError(str(args)+'\n'+p.stderr+p.stdout)
        return p
    def ns(name,*args,**kw): return cmd(['ip','netns','exec',name,*args],**kw)
    def ip(name,*args): return cmd(['ip','-n',name,*args])
    with tempfile.TemporaryDirectory(prefix='re-ss-01-netns-') as td:
        td=Path(td)
        try:
            for name in (client,router,server):
                cmd(['ip','netns','add',name]); ip(name,'link','set','lo','up')
            for a,an,b,bn in [(client,'c0',router,'lan-test'),(router,'wan-test',server,'s0')]:
                cmd(['ip','link','add',an,'netns',a,'type','veth','peer','name',bn,'netns',b])
                ip(a,'link','set',an,'up'); ip(b,'link','set',bn,'up')
            for name,device,v4,v6 in [(client,'c0','192.0.2.2/24','2001:db8:1::2/64'),(router,'lan-test','192.0.2.1/24','2001:db8:1::1/64'),(router,'wan-test','198.18.0.1/24','2001:db8:2::1/64'),(server,'s0','198.18.0.2/24','2001:db8:2::2/64')]:
                ip(name,'addr','add',v4,'dev',device); ip(name,'-6','addr','add',v6,'dev',device,'nodad')
            for name,v4,v6 in [(client,'192.0.2.1','2001:db8:1::1'),(server,'198.18.0.1','2001:db8:2::1')]:
                ip(name,'route','add','default','via',v4); ip(name,'-6','route','add','default','via',v6)
            ns(router,'sysctl','-qw','net.ipv4.ip_forward=1','net.ipv6.conf.all.forwarding=1','net.ipv4.conf.all.rp_filter=1','net.ipv4.conf.all.src_valid_mark=1')
            # Production Go generators: also check duplicate add, repeated stop,
            # one-family reload and repair, before leaving installed rules.
            print(ns(router,'env','PW2_KERNEL_TEST=1','PW2_KERNEL_INSTALL=1',binary,'-test.run=TestREConnmarkKernel','-test.v').stdout,flush=True)
            nft='''table inet passwall2 {
 chain prerouting { type filter hook prerouting priority -151; policy accept;
  iifname "lan-test" meta l4proto {tcp,udp} th dport 443 ct mark set 0x50535732 meta mark set 0x50535732 tproxy to :12345 accept
 }
}'''
            ns(router,'nft','-f','-',data=nft)
            for family in ('-4','-6'):
                ip(router,family,'rule','add','pref','1357','fwmark','0x50535732','lookup','999')
                ip(router,family,'route','add','local','0.0.0.0/0' if family=='-4' else '::/0','dev','lo','table','999')
            cmd(['openssl','req','-x509','-newkey','rsa:2048','-nodes','-keyout',str(td/'key'),'-out',str(td/'cert'),'-subj','/CN=lab.invalid','-addext','subjectAltName=DNS:lab.invalid','-days','1'])
            for name,mode in [(server,'server'),(router,'proxy')]:
                p=sp.Popen(['ip','netns','exec',name,sys.executable,'-u',self_path,mode,*([str(td/'cert'),str(td/'key')] if mode=='server' else [])],stdout=sp.PIPE,stderr=open(td/(mode+'.err'),'w'),text=True)
                processes.append(p)
                assert p.stdout.readline().strip()=='READY'
            time.sleep(.5)
            def tls(family,direct=False,check=True):
                address='198.18.0.2' if family==4 else '2001:db8:2::2'
                url='https://'+(address if family==4 else '['+address+']')+'/'
                return ns(client,'curl','--noproxy','*','-ksS','--connect-timeout','1','--max-time','3',url,check=check)
            # Negative control isolates mark-based source validation in IPv4.
            assert tls(4,check=False).returncode!=0, 'missing LAN reverse policy unexpectedly succeeded'
            print('IPv4 negative control: strict source validation + marked local route rejected TLS',flush=True)
            stubs=td/'bin'; stubs.mkdir()
            (stubs/'uci').write_text('#!/bin/sh\ncase "$*" in "-q show firewall") echo firewall.lab=zone;; "-q get firewall.lab.name") echo lan;; "-q get firewall.lab.network") echo office;; *) exit 1;; esac\n')
            (stubs/'uci').chmod(0o755)
            (td/'network.sh').write_text('network_get_device() { eval "$1=lan-test"; }\n')
            env=['env','PATH='+str(stubs)+':'+os.environ['PATH'],'PW2_NETWORK_LIB='+str(td/'network.sh'),'PW2_RETURN_STATE_DIR='+str(td/'state')]
            def refresh(action): ns(router,*env,helper,action)
            for iteration in range(3):
                refresh('start' if iteration==0 else 'sync')
                rules=ip(router,'-4','rule','show').stdout
                assert rules.count('lookup main')==2, rules
                for family,want in [(4,'198.18.0.1'),(6,'2001:db8:2::1')]:
                    result=tls(family)
                    assert result.stdout==want,(family,result.stdout,want)
                    print(f'iteration {iteration}: IPv{family} proxied TLS exit={want}',flush=True)
                assert ns(router,'sysctl','-n','net.ipv4.conf.all.src_valid_mark').stdout.strip()=='1'
            # Remove interception for a new v6 request: direct peer must be LAN.
            ns(router,'nft','flush','chain','inet','passwall2','prerouting')
            assert tls(6).stdout=='2001:db8:1::2'
            print('IPv6 direct TLS control: original client source preserved',flush=True)
            ns(router,'nft','add','rule','inet','passwall2','prerouting','iifname','lan-test','meta','l4proto','{tcp,udp}','th','dport','443','ct','mark','set','0x50535732','meta','mark','set','0x50535732','tproxy','to',':12345','accept')
            udp_code='import socket,sys; f=int(sys.argv[1]); s=socket.socket(socket.AF_INET if f==4 else socket.AF_INET6,socket.SOCK_DGRAM); s.settimeout(3); s.sendto(b"udp-lab",("198.18.0.2" if f==4 else "2001:db8:2::2",443)); print(s.recv(2048).decode())'
            for family,want in [(4,'198.18.0.1:udp-lab'),(6,'2001:db8:2::1:udp-lab')]:
                for _ in range(2): assert ns(client,sys.executable,'-c',udp_code,str(family)).stdout.strip()==want
                print(f'IPv{family} UDP echo through transparent relay: passed',flush=True)
            # A second LAN prefix and non-default policy priority/device name.
            ip(router,'addr','add','203.0.113.1/24','dev','lan-test')
            ip(client,'addr','add','203.0.113.2/24','dev','c0')
            refresh('sync')
            assert 'to 203.0.113.0/24' in ip(router,'-4','rule','show').stdout
            result=ns(client,'curl','--noproxy','*','--interface','203.0.113.2','-ksS','--max-time','3','https://198.18.0.2/')
            assert result.stdout=='198.18.0.1'
            refresh('stop'); refresh('stop')
            assert 'to 203.0.113.0/24' not in ip(router,'-4','rule','show').stdout
            assert ns(router,'sysctl','-n','net.ipv4.conf.all.rp_filter').stdout.strip()=='1'
            print('LAN prefix change + repeated stop: passed; source validation preserved',flush=True)
            if len(sys.argv) == 4:
                refresh('start')
                xray = str(Path(sys.argv[3]).resolve())
                probe = str(Path(self_path).with_name('quic-probe.py'))
                identity = str(uuid.uuid4())
                node = {'log':{'loglevel':'warning'},
                        'inbounds':[{'listen':'198.18.0.2','port':14443,'protocol':'vless',
                         'settings':{'clients':[{'id':identity}],'decryption':'none'}}],
                        'outbounds':[{'protocol':'freedom','settings':{
                         'finalRules':[{'action':'allow','ip':['198.18.0.0/24','2001:db8:2::/64']}]}}]}
                gateway = {'log':{'loglevel':'warning'},
                           'inbounds':[
                            {'tag':'tproxy-v4','listen':'0.0.0.0','port':12346,'protocol':'tunnel',
                             'settings':{'allowedNetwork':'tcp,udp','followRedirect':True},
                             'streamSettings':{'sockopt':{'tproxy':'tproxy'}}},
                            {'tag':'tproxy-v6','listen':'::','port':12347,'protocol':'tunnel',
                             'settings':{'allowedNetwork':'tcp,udp','followRedirect':True},
                             'streamSettings':{'sockopt':{'tproxy':'tproxy'}}}],
                           'outbounds':[{'protocol':'vless','settings':{'vnext':[{
                               'address':'198.18.0.2','port':14443,
                               'users':[{'id':identity,'encryption':'none'}]}]}}]}
                for name, config, role in [(server,node,'lab-node'),(router,gateway,'lab-gateway')]:
                    path = td/(role+'.json')
                    path.write_text(json.dumps(config))
                    ns(name,xray,'run','-test','-c',str(path))
                    log = open(td/(role+'.log'),'w')
                    processes.append(sp.Popen(['ip','netns','exec',name,xray,'run','-c',str(path)],stdout=log,stderr=log))
                time.sleep(.5)
                quic = sp.Popen(['ip','netns','exec',server,sys.executable,'-u',probe,'server',str(td/'cert'),str(td/'key')],stdout=sp.PIPE,text=True)
                processes.append(quic)
                assert quic.stdout.readline().strip() == 'READY'
                ns(router,'nft','flush','chain','inet','passwall2','prerouting')
                for addr,want in [('198.18.0.2','192.0.2.2'),('2001:db8:2::2','2001:db8:1::2')]:
                    observed = ns(client,sys.executable,probe,'client',str(td/'cert'),addr).stdout.strip()
                    assert observed == want+' quic-ok',observed
                ns(router,'nft','-f','-',data=(
                    'add rule inet passwall2 prerouting iifname "lan-test" meta nfproto ipv4 meta l4proto {tcp,udp} th dport {443,4443} ct mark set 0x50535732 meta mark set 0x50535732 tproxy ip to :12346 accept\n'
                    'add rule inet passwall2 prerouting iifname "lan-test" meta nfproto ipv6 meta l4proto {tcp,udp} th dport {443,4443} ct mark set 0x50535732 meta mark set 0x50535732 tproxy ip6 to :12347 accept\n'
                ))
                for family,address in [(4,'198.18.0.2'),(6,'2001:db8:2::2')]:
                    assert tls(family).stdout == address
                    observed = ns(client,sys.executable,probe,'client',str(td/'cert'),address).stdout.strip()
                    assert observed == address+' quic-ok',observed
                    print(f'IPv{family} TLS + authenticated QUIC stream via Xray VLESS exit={address}; direct control passed',flush=True)
            print('Not exercised here: hardware NSS, installed PassWall2 user configuration, Reality/Hysteria2 nodes or device boot',flush=True)
        except Exception:
            for fname in ('lab-gateway.log', 'lab-node.log', 'server.err', 'proxy.err'):
                fp = td / fname
                if fp.exists():
                    print(f'=== {fname} ===\n{fp.read_text()[-4000:]}', file=sys.stderr, flush=True)
            raise
        finally:
            for p in processes: p.terminate()
            for p in processes: p.wait(timeout=5)
            for name in (client,router,server): cmd(['ip','netns','del',name],check=False)


if __name__=='__main__': main()
