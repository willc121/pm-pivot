"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import { fromVideo, type Shot } from "./picture";

const BLOCKED = "The camera is blocked. Allow it in your browser’s settings, or choose a photo.";
const FAILED = "The camera didn’t start. Choose a photo instead.";

type Props = {
  onTake: (shot: Shot) => void;
  /** With a note if something went wrong. */
  onClose: (note?: string) => void;
};

/** The live view. Whatever is on screen when the button is pressed gets checked. */
export default function Camera({ onTake, onClose }: Props) {
  const video = useRef<HTMLVideoElement>(null);
  // Phones start with the camera on the back.
  const [which, setWhich] = useState<MediaTrackConstraints>({ facingMode: { ideal: "environment" } });
  /** The camera to switch to, if there is another. */
  const [other, setOther] = useState<MediaTrackConstraints | null>(null);
  const [mirrored, setMirrored] = useState(false);
  const [ready, setReady] = useState(false);
  const close = useEffectEvent(onClose);

  useEffect(() => {
    const el = video.current!;
    let stream: MediaStream | undefined;
    let gone = false;
    const stop = () => stream?.getTracks().forEach((track) => track.stop());
    const start = async () => {
      stream = await navigator.mediaDevices.getUserMedia({
        video: { ...which, width: { ideal: 1920 }, height: { ideal: 1080 } },
      });
      if (gone) return stop();
      const [track] = stream.getVideoTracks();
      track.onended = () => close(FAILED);
      el.srcObject = stream;
      const { facingMode, deviceId } = track.getSettings();
      // Like a mirror, unless it points away from you.
      setMirrored(facingMode !== "environment");
      const cameras = (await navigator.mediaDevices.enumerateDevices()).filter(({ kind }) => kind === "videoinput");
      if (gone) return;
      const next = cameras[(cameras.findIndex((camera) => camera.deviceId === deviceId) + 1) % cameras.length];
      if (cameras.length < 2) setOther(null);
      // Phones list every lens, so go by which way it faces.
      else if (facingMode) setOther({ facingMode: { ideal: facingMode === "user" ? "environment" : "user" } });
      else setOther({ deviceId: { exact: next.deviceId } });
    };
    start().catch((error) => {
      if (!gone) close(error?.name === "NotAllowedError" ? BLOCKED : FAILED);
    });
    return () => {
      gone = true;
      stop();
    };
  }, [which]);

  const take = async () => {
    if (!ready) return;
    setReady(false);
    video.current!.pause();
    onTake(await fromVideo(video.current!, mirrored));
  };

  return (
    <div className="camera" onKeyDown={(event) => event.key === "Escape" && onClose()}>
      <video
        ref={video}
        autoPlay
        playsInline
        muted
        aria-label="What the camera sees"
        data-mirrored={mirrored || undefined}
        onPlaying={() => setReady(true)}
      />
      <div className="checker-result">
        <p className="caption" role="status">
          {ready ? "" : "Starting the camera."}
        </p>
        <div className="buttons">
          <button type="button" className="button" autoFocus aria-disabled={!ready} onClick={take}>
            Take the photo
          </button>
          {other && (
            <button
              type="button"
              className="button"
              data-outline
              onClick={() => {
                setReady(false);
                setWhich(other);
              }}
            >
              Flip
            </button>
          )}
          <button type="button" className="button" data-outline onClick={() => onClose()}>
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
}
