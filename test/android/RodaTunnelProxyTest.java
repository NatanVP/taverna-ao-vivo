import com.tailscale.ipn.RodaTunnelProxy;
import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.util.Arrays;
import java.util.concurrent.*;
import java.util.concurrent.atomic.AtomicInteger;

public class RodaTunnelProxyTest {
  static final String HOST = "natan.tailcdc9d1.ts.net";
  static void require(boolean value, String label) { if (!value) throw new AssertionError(label); }
  static String headers(InputStream in) throws IOException {
    ByteArrayOutputStream out = new ByteArrayOutputStream(); int end = 0;
    while (out.size() < 16384) {
      int b = in.read(); if (b == -1) break; out.write(b); end = (end << 8) | b;
      if (end == 0x0d0a0d0a) break;
    }
    return out.toString(StandardCharsets.US_ASCII.name());
  }
  static Socket client(RodaTunnelProxy proxy) throws IOException {
    Socket socket = new Socket("127.0.0.1", proxy.getPort()); socket.setSoTimeout(5000); return socket;
  }
  static void reject(RodaTunnelProxy proxy, String request, String expected) throws Exception {
    try (Socket socket = client(proxy)) {
      socket.getOutputStream().write(request.getBytes(StandardCharsets.US_ASCII));
      require(headers(socket.getInputStream()).contains(expected), "reject " + request.substring(0, Math.min(50, request.length())));
    }
  }
  public static void main(String[] args) throws Exception {
    if (args.length == 1) {
      try (RodaTunnelProxy proxy = new RodaTunnelProxy(HOST, socket -> socket.connect(new InetSocketAddress(args[0], 443), 12000), message -> System.err.println(message))) {
        System.out.println(proxy.getPort()); System.out.flush(); System.in.read();
      }
      return;
    }
    AtomicInteger connects = new AtomicInteger();
    ExecutorService serverWork = Executors.newSingleThreadExecutor();
    try (ServerSocket upstream = new ServerSocket(0, 8, InetAddress.getByName("127.0.0.1"));
         RodaTunnelProxy proxy = new RodaTunnelProxy(HOST, socket -> {
           connects.incrementAndGet(); socket.connect(upstream.getLocalSocketAddress(), 1000);
         }, message -> {})) {
      // Binary payload in the same write as CONNECT must survive parsing. Response is
      // sent only after the client's half-close, catching premature tunnel teardown.
      byte[] payload = new byte[131072]; new java.util.Random(7).nextBytes(payload);
      Future<?> reply = serverWork.submit(() -> {
        try (Socket socket = upstream.accept()) {
          socket.setSoTimeout(5000);
          byte[] received = socket.getInputStream().readAllBytes();
          require(Arrays.equals(payload, received), "upstream exact bytes");
          socket.getOutputStream().write(received);
        } catch (IOException e) { throw new RuntimeException(e); }
      });
      try (Socket socket = client(proxy)) {
        ByteArrayOutputStream wire = new ByteArrayOutputStream();
        wire.write(("CONNECT " + HOST + ":443 HTTP/1.1\r\nHost: " + HOST + ":443\r\n\r\n").getBytes(StandardCharsets.US_ASCII));
        wire.write(payload); socket.getOutputStream().write(wire.toByteArray());
        require(headers(socket.getInputStream()).contains("200 Connection Established"), "CONNECT accepted");
        socket.shutdownOutput();
        require(Arrays.equals(payload, socket.getInputStream().readAllBytes()), "downstream exact bytes after half-close");
      }
      reply.get(5, TimeUnit.SECONDS);
      reject(proxy, "CONNECT example.com:443 HTTP/1.1\r\n\r\n", "403");
      reject(proxy, "CONNECT " + HOST + ":80 HTTP/1.1\r\n\r\n", "403");
      reject(proxy, "CONNECT " + HOST + ".evil:443 HTTP/1.1\r\n\r\n", "403");
      reject(proxy, "GET https://" + HOST + "/ HTTP/1.1\r\n\r\n", "403");
      reject(proxy, "CONNECT " + HOST + ":443 HTTP/1.1\r\nX: " + "x".repeat(8200) + "\r\n\r\n", "502");
      require(connects.get() == 1, "rejected requests never dial upstream");
      try (Socket socket = client(proxy)) {
        socket.getOutputStream().write(("CONNECT " + HOST + ":443 HTTP/1.1\r\n\r\n").getBytes(StandardCharsets.US_ASCII));
        require(headers(socket.getInputStream()).contains("200"), "second CONNECT");
        try (Socket peer = upstream.accept()) {
          peer.setSoTimeout(5000); proxy.disconnect();
          require(socket.getInputStream().read() == -1, "network loss closes client");
          require(peer.getInputStream().read() == -1, "network loss closes upstream");
        }
      }
      try (RodaTunnelProxy failing = new RodaTunnelProxy(HOST, socket -> { throw new UnknownHostException("no network"); }, message -> {})) {
        reject(failing, "CONNECT " + HOST + ":443 HTTP/1.1\r\n\r\n", "502");
      }
      System.out.println("PASS: binary transport, half-close, origin/port/method restrictions, bounded headers, disconnect and dial failure");
    } finally { serverWork.shutdownNow(); }
  }
}
