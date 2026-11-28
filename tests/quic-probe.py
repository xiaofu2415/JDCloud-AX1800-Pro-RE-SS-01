"""A TLS-verified QUIC bidirectional stream; the server returns its peer IP."""
import asyncio
import ipaddress
import sys

from aioquic.asyncio import QuicConnectionProtocol, connect, serve
from aioquic.quic.configuration import QuicConfiguration
from aioquic.quic.events import StreamDataReceived


class EchoPeer(QuicConnectionProtocol):
    def datagram_received(self, data, addr):
        self.peer_ip = ipaddress.ip_address(addr[0])
        super().datagram_received(data, addr)

    def quic_event_received(self, event):
        if isinstance(event, StreamDataReceived) and event.end_stream:
            body = str(self.peer_ip).encode() + b" " + event.data
            self._quic.send_stream_data(event.stream_id, body, end_stream=True)
            self.transmit()


async def main():
    role, cert, argument = sys.argv[1:]
    config = QuicConfiguration(is_client=role == "client", alpn_protocols=["re-ss-01-lab"])
    if role == "server":
        config.load_cert_chain(cert, argument)
        servers = [await serve(host, 4443, configuration=config, create_protocol=EchoPeer)
                   for host in ("198.18.0.2", "2001:db8:2::2")]
        print("READY", flush=True)
        try:
            await asyncio.Event().wait()
        finally:
            for server in servers:
                server.close()
    else:
        config.load_verify_locations(cafile=cert)
        config.server_name = "lab.invalid"
        async with connect(argument, 4443, configuration=config) as protocol:
            reader, writer = await protocol.create_stream()
            writer.write(b"quic-ok")
            writer.write_eof()
            print((await reader.read()).decode(), flush=True)


if __name__ == "__main__":
    asyncio.run(main() if sys.argv[1] == "server" else asyncio.wait_for(main(), 8))
