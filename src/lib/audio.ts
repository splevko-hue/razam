export interface RecordedAudio {
  base64: string;
  mimeType: string;
}

function pickSupportedMimeType(): string {
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/mp4',
    'audio/ogg;codecs=opus',
  ];
  for (const type of candidates) {
    if (typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(type)) {
      return type;
    }
  }
  return 'audio/webm';
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = String(reader.result || '');
      const commaIdx = result.indexOf(',');
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

export class VoiceRecorder {
  private mediaRecorder: MediaRecorder | null = null;
  private stream: MediaStream | null = null;
  private chunks: Blob[] = [];
  private mimeType = 'audio/webm';

  async start(): Promise<void> {
    if (!navigator.mediaDevices?.getUserMedia) {
      throw new Error('Галасавы ўвод не падтрымліваецца ў гэтым браўзэры');
    }

    this.stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    this.mimeType = pickSupportedMimeType();
    this.chunks = [];

    this.mediaRecorder = new MediaRecorder(this.stream, {
      mimeType: this.mimeType,
    });

    this.mediaRecorder.ondataavailable = (e) => {
      if (e.data.size > 0) {
        this.chunks.push(e.data);
      }
    };

    this.mediaRecorder.start(200);
  }

  async stop(): Promise<RecordedAudio> {
    return new Promise((resolve, reject) => {
      const recorder = this.mediaRecorder;
      if (!recorder) {
        this.cleanup();
        return reject(new Error('Запіс не быў запушчаны'));
      }

      recorder.onstop = async () => {
        try {
          const cleanMime = this.mimeType.split(';')[0] || 'audio/webm';
          const blob = new Blob(this.chunks, { type: cleanMime });
          this.cleanup();
          if (blob.size < 400) {
            return reject(new Error('Запіс занадта кароткі'));
          }
          const base64 = await blobToBase64(blob);
          resolve({ base64, mimeType: cleanMime });
        } catch (err) {
          this.cleanup();
          reject(err);
        }
      };

      recorder.stop();
    });
  }

  cancel(): void {
    if (this.mediaRecorder && this.mediaRecorder.state !== 'inactive') {
      this.mediaRecorder.onstop = null;
      this.mediaRecorder.stop();
    }
    this.cleanup();
  }

  private cleanup(): void {
    if (this.stream) {
      for (const track of this.stream.getTracks()) {
        track.stop();
      }
    }
    this.stream = null;
    this.mediaRecorder = null;
    this.chunks = [];
  }
}
