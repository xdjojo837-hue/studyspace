// Official YouTube IFrame Player API loader & Thai error mapper
// Reference: https://developers.google.com/youtube/iframe_api_reference

export interface YTPlayerOptions {
  height?: string | number;
  width?: string | number;
  videoId?: string;
  playerVars?: Record<string, string | number | undefined>;
  events?: {
    onReady?: (event: { target: YTPlayerInstance }) => void;
    onStateChange?: (event: { target: YTPlayerInstance; data: number }) => void;
    onError?: (event: { target: YTPlayerInstance; data: number }) => void;
  };
}

export interface YTPlayerInstance {
  destroy: () => void;
  playVideo: () => void;
  pauseVideo: () => void;
  stopVideo: () => void;
  seekTo: (seconds: number, allowSeekAhead: boolean) => void;
  setVolume: (volume: number) => void;
  getVolume: () => number;
  mute: () => void;
  unMute: () => void;
  isMuted: () => boolean;
  getCurrentTime: () => number;
  getDuration: () => number;
  getPlayerState: () => number;
  nextVideo: () => void;
  previousVideo: () => void;
  getPlaylistIndex?: () => number;
  getPlaylist?: () => string[];
  getIframe?: () => HTMLIFrameElement;
}

export interface YTNamespace {
  Player: new (element: HTMLElement | string, options: YTPlayerOptions) => YTPlayerInstance;
  PlayerState: {
    UNSTARTED: number;
    ENDED: number;
    PLAYING: number;
    PAUSED: number;
    BUFFERING: number;
    CUED: number;
  };
}

declare global {
  interface Window {
    YT?: YTNamespace;
    onYouTubeIframeAPIReady?: () => void;
  }
}

let apiLoadPromise: Promise<YTNamespace> | null = null;
const API_LOAD_TIMEOUT_MS = 12000;

export function loadYouTubeIframeApi(): Promise<YTNamespace> {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('YouTube IFrame API ใช้ได้เฉพาะในเบราว์เซอร์เท่านั้น'));
  }

  if (window.YT && typeof window.YT.Player === 'function') {
    return Promise.resolve(window.YT);
  }

  if (apiLoadPromise) {
    return apiLoadPromise;
  }

  apiLoadPromise = new Promise<YTNamespace>((resolve, reject) => {
    let settled = false;

    const timer = window.setTimeout(() => {
      if (settled) return;
      settled = true;
      apiLoadPromise = null;
      reject(
        new Error(
          'หมดเวลารอโหลด YouTube IFrame API (12 วินาที) กรุณาตรวจสอบอินเทอร์เน็ตหรือการบล็อกสคริปต์ของเบราว์เซอร์'
        )
      );
    }, API_LOAD_TIMEOUT_MS);

    const prevCallback = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      if (typeof prevCallback === 'function') {
        try {
          prevCallback();
        } catch {
          // Ignore unrelated callbacks
        }
      }
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      if (window.YT && typeof window.YT.Player === 'function') {
        resolve(window.YT);
      } else {
        apiLoadPromise = null;
        reject(new Error('โหลดสคริปต์ YouTube สำเร็จแต่ไม่พบตัวสร้างเครื่องเล่น YT.Player'));
      }
    };

    const existingScript = document.querySelector<HTMLScriptElement>(
      'script[src="https://www.youtube.com/iframe_api"]'
    );
    if (!existingScript) {
      const script = document.createElement('script');
      script.src = 'https://www.youtube.com/iframe_api';
      script.async = true;
      script.onerror = () => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timer);
        apiLoadPromise = null;
        reject(
          new Error(
            'ไม่สามารถโหลดสคริปต์ https://www.youtube.com/iframe_api ได้ (อาจถูกบล็อกโดยเครือข่ายหรือส่วนขยาย)'
          )
        );
      };
      document.head.appendChild(script);
    }
  });

  return apiLoadPromise;
}

export function mapYouTubeErrorCodeToThai(code: number): {
  title: string;
  detail: string;
  possibleCauses: string;
} {
  switch (code) {
    case 2:
      return {
        title: 'รหัสวิดีโอหรือพารามิเตอร์ไม่ถูกต้อง (Error 2)',
        detail: 'วิดีโอนี้ไม่สามารถเล่นภายในแอปได้เนื่องจากรหัสวิดีโอหรือเพลย์ลิสต์ไม่ถูกต้อง',
        possibleCauses: 'ตรวจสอบว่าคัดลอก ID ครบ 11 ตัวอักษรและไม่มีอักขระเกินมา',
      };
    case 5:
      return {
        title: 'เครื่องเล่น HTML5 เกิดข้อผิดพลาด (Error 5)',
        detail: 'วิดีโอนี้ไม่สามารถเล่นภายในแอปได้บนเครื่องเล่น HTML5 ของเบราว์เซอร์นี้',
        possibleCauses: 'อาจเกิดจากข้อจำกัดรูปแบบวิดีโอ การเข้ารหัส DRM หรือข้อขัดข้องชั่วคราวของ YouTube',
      };
    case 100:
      return {
        title: 'ไม่พบวิดีโอหรือวิดีโอเป็นส่วนตัว (Error 100)',
        detail: 'วิดีโอนี้ไม่สามารถเล่นภายในแอปได้ เนื่องจากถูกลบ ถูกตั้งค่าเป็นส่วนตัว หรือไม่มีอยู่จริง',
        possibleCauses: 'เจ้าของช่องอาจลบคลิป เปลี่ยนสถานะเป็น Private หรือเพลย์ลิสต์ไม่สามารถเข้าถึงได้',
      };
    case 101:
    case 150:
      return {
        title: `เจ้าของช่องไม่อนุญาตให้เล่นแบบฝัง (Error ${code})`,
        detail: 'วิดีโอนี้ไม่สามารถเล่นภายในแอปได้เนื่องจากเจ้าของลิขสิทธิ์หรือช่องปิดการฝัง (Embedding disabled)',
        possibleCauses: 'พบได้บ่อยกับมิวสิกวิดีโอ เพลงค่ายใหญ่ วิดีโอจำกัดอายุ หรือวิดีโอที่จำกัดภูมิภาค (Region-restricted)',
      };
    default:
      return {
        title: `เกิดข้อผิดพลาดจาก YouTube (Error ${code})`,
        detail: 'วิดีโอนี้ไม่สามารถเล่นภายในแอปได้ในขณะนี้',
        possibleCauses: 'อาจเกิดจากข้อจำกัดด้านลิขสิทธิ์ เครือข่าย หรืออายุ/ภูมิภาคของผู้ชม',
      };
  }
}

export function getSafeOrigin(): string | undefined {
  if (typeof window === 'undefined') return undefined;
  const origin = window.location.origin;
  if (!origin || origin === 'null') return undefined;
  return origin;
}
