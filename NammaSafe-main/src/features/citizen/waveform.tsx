import { useEffect, useRef } from "react";

export function Waveform({ stream }: { stream: MediaStream | null }) {
  const target = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = target.current;
    if (!stream || !canvas || typeof AudioContext === "undefined") return;
    const context = canvas.getContext("2d");
    if (!context) return;
    const audio = new AudioContext();
    const source = audio.createMediaStreamSource(stream);
    const analyser = audio.createAnalyser();
    analyser.fftSize = 512;
    source.connect(analyser);
    const samples = new Uint8Array(analyser.fftSize);
    let animation = 0;
    function paint() {
      if (!context || !canvas) return;
      analyser.getByteTimeDomainData(samples);
      context.clearRect(0, 0, canvas.width, canvas.height);
      context.strokeStyle = getComputedStyle(canvas).color;
      context.lineWidth = 2;
      context.beginPath();
      samples.forEach((sample, index) => {
        const x = (index * canvas.width) / (samples.length - 1);
        const y = (sample * canvas.height) / 256;
        if (index === 0) context.moveTo(x, y);
        else context.lineTo(x, y);
      });
      context.stroke();
      animation = requestAnimationFrame(paint);
    }
    void audio.resume().catch(() => undefined);
    paint();
    return () => {
      cancelAnimationFrame(animation);
      source.disconnect();
      analyser.disconnect();
      void audio.close().catch(() => undefined);
    };
  }, [stream]);
  return (
    <canvas
      ref={target}
      width={300}
      height={36}
      aria-hidden="true"
      className="h-9 min-w-0 flex-1 text-primary"
    />
  );
}
