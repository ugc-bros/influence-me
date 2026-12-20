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

export async function inspectClip(data: Uint8Array, type: keyof typeof formats) {
  const input = new Input({ source: new BufferSource(data), formats: [MP4, QTFF, WEBM] });
  try {
    const format = await input.getFormat();
    const video = await input.getPrimaryVideoTrack();
    if (!video || format !== formats[type]) throw new Error("Unsupported media.");
    const duration = await video.computeDuration();
    if (!Number.isFinite(duration) || duration <= 0) throw new Error("Invalid duration.");
    const audio = await input.getPrimaryAudioTrack();
    const packet = audio && await new EncodedPacketSink(audio).getFirstPacket();
    return {
      duration, audioTrack: Boolean(packet?.data.byteLength),
      format: format === MP4 ? "mp4" as const : format === WEBM ? "webm" as const : "mov" as const,
    };
  } finally {
    input.dispose();
  }
}
