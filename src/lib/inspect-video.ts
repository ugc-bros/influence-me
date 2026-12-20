import { BufferSource, EncodedPacketSink, Input, MP4, QTFF, WEBM } from "mediabunny";

const formats = { "video/mp4": MP4, "video/x-m4v": MP4, "video/quicktime": QTFF, "video/webm": WEBM };

export async function isVideo(data: Uint8Array, type: keyof typeof formats) {
  const input = new Input({ source: new BufferSource(data), formats: [MP4, QTFF, WEBM] });
  try {
    if (await input.getFormat() !== formats[type]) return false;
    const track = await input.getPrimaryVideoTrack();
    if (!track || !await track.getCodec()) return false;
    const [width, height, packet] = await Promise.all([
      track.getCodedWidth(), track.getCodedHeight(), new EncodedPacketSink(track).getFirstPacket(),
    ]);
    return width > 0 && height > 0 && Boolean(packet?.data.byteLength);
  } catch {
    return false;
  } finally {
    input.dispose();
  }
}
