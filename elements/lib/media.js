// What the camera and the microphone share.

export const stopStream = (stream) => stream?.getTracks().forEach((track) => track.stop());

// The <option>s of a device chooser. Devices only have names after the person
// has given permission.
//   kind: 'videoinput' or 'audioinput'; current: the deviceId in use
export async function deviceOptions(kind, fallbackName, current) {
  const devices = await navigator.mediaDevices.enumerateDevices().catch(() => []);
  return devices
    .filter((device) => device.kind === kind)
    .map(
      ({label, deviceId}, i) =>
        new Option(label || `${fallbackName} ${i + 1}`, deviceId, false, deviceId === current)
    );
}
