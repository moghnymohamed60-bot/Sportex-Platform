'use client';
import jsQR from 'jsqr';
import { useTranslations } from 'next-intl';
import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { Notice } from '@/components/ui/parts';

const WIDTH = 640;

/** Reads a QR code with the camera of the computer or tablet. Pictures never leave the page. */
export function Scanner({ onCode }: { onCode: (code: string) => void }) {
  const t = useTranslations('staff.gate');
  const [on, setOn] = useState(false);
  const [problem, setProblem] = useState<'blocked' | 'missing' | null>(null);
  const video = useRef<HTMLVideoElement>(null);
  const found = useRef(onCode);
  useEffect(() => {
    found.current = onCode;
  });

  useEffect(() => {
    if (!on) return;
    let stream: MediaStream | undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let stopped = false;
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d', { willReadFrequently: true });

    const look = () => {
      const picture = video.current;
      if (stopped || !picture || !context) return;
      if (picture.videoWidth) {
        canvas.width = WIDTH;
        canvas.height = Math.round((WIDTH * picture.videoHeight) / picture.videoWidth);
        context.drawImage(picture, 0, 0, canvas.width, canvas.height);
        const { data, width, height } = context.getImageData(0, 0, canvas.width, canvas.height);
        const code = jsQR(data, width, height, { inversionAttempts: 'dontInvert' });
        if (code?.data) {
          setOn(false);
          found.current(code.data);
          return;
        }
      }
      timer = setTimeout(look, 200);
    };

    void (async () => {
      try {
        // Without HTTPS the browser has no `mediaDevices` at all.
        if (!navigator.mediaDevices) throw new DOMException('', 'NotFoundError');
        const opened = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'environment' },
        });
        if (stopped) {
          opened.getTracks().forEach((track) => track.stop());
          return;
        }
        stream = opened;
        if (!video.current) return;
        video.current.srcObject = stream;
        await video.current.play();
        look();
      } catch (error) {
        if (stopped) return;
        const refused = error instanceof DOMException && error.name === 'NotAllowedError';
        setProblem(refused ? 'blocked' : 'missing');
        setOn(false);
      }
    })();
    return () => {
      stopped = true;
      clearTimeout(timer);
      stream?.getTracks().forEach((track) => track.stop());
    };
  }, [on]);

  return (
    <div className="space-y-3">
      {on && (
        <video
          ref={video}
          muted
          playsInline
          aria-label={t('camera')}
          className="aspect-4/3 w-full rounded-xl bg-navy object-cover"
        />
      )}
      <Button
        size="lg"
        variant={on ? 'outline' : 'primary'}
        className="w-full"
        onClick={() => {
          setProblem(null);
          setOn(!on);
        }}
      >
        <Icon name="qr" />
        {t(on ? 'stop' : 'scan')}
      </Button>
      <div role="alert">{problem && <Notice tone="amber">{t(problem)}</Notice>}</div>
    </div>
  );
}
