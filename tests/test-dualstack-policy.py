#!/usr/bin/env python3
import json
import os
from pathlib import Path
import subprocess
import tempfile
import unittest

ROOT=Path(__file__).resolve().parents[1]
HELPER=ROOT/'files/usr/libexec/re-ss-01-tproxy-return'

class Policy(unittest.TestCase):
    def setUp(self):
        self.temp=tempfile.TemporaryDirectory()
        self.root=Path(self.temp.name)
        self.model=self.root/'model.json'
        self.data={'prefixes':['10.77.0.0/24'],'rules':[[4000,None,'0x50535732','999'],[3999,None,'0x123','100']], 'legacy':None}
        self.save()
        (self.root/'network.sh').write_text('network_get_device() { eval "$1=lab-lan.7"; }\n')
        binary=self.root/'ip'
        binary.write_text('''#!/usr/bin/env python3
import json,os,sys
from pathlib import Path
p=Path(os.environ['MODEL']); m=json.loads(p.read_text()); a=sys.argv[1:]
if a==['-4','rule','show']:
 for pref,dest,mark,table in sorted(m['rules']):
  print(str(pref)+': from all'+(' to '+dest if dest else '')+' fwmark '+mark+' lookup '+table)
elif a[1:4]==['route','show','table']:
 assert a[-3:] == ['lab-lan.7','scope','link'], a
 for prefix in m['prefixes']: print(prefix+' dev lab-lan.7 proto kernel scope link src 10.77.0.1')
elif a[1:3] in (['rule','add'],['rule','del']):
 def get(k): return a[a.index(k)+1]
 row=[int(get('priority')),get('to'),get('fwmark').split('/')[0],get('lookup')]
 if a[2]=='add':
  assert row not in m['rules'],'duplicate rule'
  m['rules'].append(row)
 elif row in m['rules']: m['rules'].remove(row)
 else: sys.exit(2)
 p.write_text(json.dumps(m))
else: raise ValueError(a)
''')
        binary.chmod(0o755)
        binary=self.root/'uci'
        binary.write_text('''#!/usr/bin/env python3
import json,os,sys
from pathlib import Path
p=Path(os.environ['MODEL']); m=json.loads(p.read_text()); a=sys.argv[1:]
if a==['-q','show','firewall']: print('firewall.zone0=zone')
elif a==['-q','get','firewall.zone0.name']: print('lan')
elif a==['-q','get','firewall.zone0.network']: print('office')
elif a==['-q','delete','network.pw2_lan_mark_return']: m['legacy']=None; p.write_text(json.dumps(m))
elif a==['-q','commit','network']: pass
elif a[1]=='get' and a[2].startswith('network.pw2_lan_mark_return') and m['legacy']:
 key=a[2].split('.')[-1]
 print('rule' if key=='pw2_lan_mark_return' else m['legacy'][key])
elif a==['-q','show','network.pw2_lan_mark_return'] and m['legacy']:
 print('network.pw2_lan_mark_return=rule')
 for k,v in m['legacy'].items(): print("network.pw2_lan_mark_return."+k+"='"+v+"'")
else: sys.exit(1)
''')
        binary.chmod(0o755)
        self.env={**os.environ,'MODEL':str(self.model),'PATH':str(self.root)+':'+os.environ['PATH'],'PW2_RETURN_STATE_DIR':str(self.root/'state'),'PW2_NETWORK_LIB':str(self.root/'network.sh'),'PW2_MIGRATION_DIR':str(self.root/'migration')}
    def tearDown(self): self.temp.cleanup()
    def save(self): self.model.write_text(json.dumps(self.data))
    def read(self): self.data=json.loads(self.model.read_text()); return self.data['rules']
    def run_helper(self,action):
        p=subprocess.run([str(HELPER),action],env=self.env,text=True,capture_output=True)
        self.assertEqual(p.returncode,0,p.stdout+p.stderr)
    def test_reload_stop_prefix_change(self):
        self.run_helper('start'); first=self.read()
        self.assertIn([3998,'10.77.0.0/24','0x50535732','main'],first)
        self.run_helper('sync'); self.assertEqual(self.read(),first)
        self.data['prefixes']=['172.22.18.0/23']; self.save()
        self.run_helper('sync'); self.assertNotIn([3998,'10.77.0.0/24','0x50535732','main'],self.read())
        self.assertIn([3998,'172.22.18.0/23','0x50535732','main'],self.read())
        self.run_helper('stop'); self.run_helper('stop')
        self.assertEqual(len(self.read()),2)
    def test_disabled_proxy_no_rules(self):
        self.run_helper('start')
        self.data['rules']=[r for r in self.read() if r[3]!='999']; self.save()
        self.run_helper('sync'); self.assertEqual(len(self.read()),1)
    def test_legacy_migrates_once(self):
        self.data['legacy']={'mark':'0x50535732','lookup':'main','dest':'10.77.0.0/24','priority':'3888'}
        self.data['rules'].append([3888,'10.77.0.0/24','0x50535732','main']); self.save()
        self.run_helper('start'); rules=self.read()
        self.assertIsNone(self.data['legacy'])
        self.assertEqual(len([r for r in rules if r[1]=='10.77.0.0/24']),1)
        self.assertTrue((self.root/'migration/pw2_lan_mark_return.uci').exists())
        self.run_helper('sync'); self.assertEqual(self.read(),rules)
    def test_user_owned_equivalent_not_duplicated_or_deleted(self):
        self.data['rules'].append([3888,'10.77.0.0/24','0x50535732','main']); self.save()
        original=self.read(); self.run_helper('start'); self.run_helper('stop')
        self.assertEqual(self.read(),original)
    def test_exact_nft_workaround_migrated_but_user_edits_kept(self):
        path=self.root/'etc/nftables.d/95-pw2-lan-restore-mark.nft'; path.parent.mkdir(parents=True)
        original='chain pw2_lan_restore_mark {\n    type filter hook prerouting priority -140; policy accept;\n    iifname "lab-lan.7" meta l4proto { tcp, udp } ct direction original ct mark 0x50535732 meta mark 0x00530000 counter meta mark set 0x50535732 comment "Restore truncated PassWall2 mark only"\n}\n'
        path.write_text(original+'# user custom addition\n')
        script=ROOT/'files/etc/uci-defaults/12-re-ss-01-legacy-mark'
        env={**self.env,'PW2_MIGRATION_ROOT':str(self.root)}
        subprocess.run([str(script)],env=env,check=True)
        self.assertTrue(path.exists())
        path.write_text(original)
        subprocess.run([str(script)],env=env,check=True)
        self.assertFalse(path.exists())
        self.assertEqual((self.root/'etc/re-ss-01-migrations/95-pw2-lan-restore-mark.nft.disabled').read_text(),original)

if __name__=='__main__': unittest.main()
