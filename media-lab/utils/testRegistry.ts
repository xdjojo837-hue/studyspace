import type { FeasibilityTestItem, TestCategoryId, TestStatus } from '../types';

export const TEST_CATEGORY_LABELS_TH: Record<TestCategoryId, string> = {
  youtube_video: 'A. วิดีโอ YouTube (IFrame Player)',
  youtube_playlist: 'B. เพลย์ลิสต์ YouTube',
  focus_integration: 'C. การทำงานร่วมกับ Focus Timer',
  mp3: 'D. ไฟล์เสียง MP3 ในเครื่อง (IndexedDB)',
};

export function createInitialFeasibilityTests(): FeasibilityTestItem[] {
  return [
    // A. YouTube Video
    {
      id: 'yt_url_validation',
      category: 'youtube_video',
      name: 'ตรวจสอบและแปลงรูปแบบ URL YouTube',
      description: 'รองรับ watch?v=, youtu.be/, shorts/, embed/ และปฏิเสธโดเมนที่ไม่เกี่ยวข้อง',
      status: 'not_tested',
      result: 'รอการรันชุดทดสอบอัตโนมัติ',
      verified: false,
      mode: 'auto',
    },
    {
      id: 'yt_api_init',
      category: 'youtube_video',
      name: 'โหลด Official YouTube IFrame API',
      description: 'โหลด https://www.youtube.com/iframe_api และรอ onYouTubeIframeAPIReady',
      status: 'not_tested',
      result: 'ยังไม่ได้เรียกโหลดเครื่องเล่น YouTube',
      verified: false,
      mode: 'runtime',
    },
    {
      id: 'yt_player_render',
      category: 'youtube_video',
      name: 'แสดงเครื่องเล่นขนาดขั้นต่ำตามนโยบาย (>= 200×200 px)',
      description: 'ตรวจสอบขนาด iframe จริงในหน้าจอและไม่มีองค์ประกอบทับตัวควบคุม',
      status: 'not_tested',
      result: 'ยังไม่ได้ตรวจสอบการแสดงผลเครื่องเล่น',
      verified: false,
      mode: 'runtime',
    },
    {
      id: 'yt_playback',
      category: 'youtube_video',
      name: 'เล่นวิดีโอจริง (Playback started)',
      description: 'ตรวจจับ event onStateChange = PLAYING จาก YouTube IFrame API',
      status: 'not_tested',
      result: 'ต้องกดปุ่มเล่นบนเครื่องเล่น YouTube ด้วยตัวเอง',
      verified: false,
      mode: 'runtime',
    },
    {
      id: 'yt_pause_resume',
      category: 'youtube_video',
      name: 'หยุดชั่วคราวและเล่นต่อ (Pause / Resume)',
      description: 'ตรวจจับการเปลี่ยนสถานะ PAUSED แล้วกลับมา PLAYING',
      status: 'not_tested',
      result: 'ยังไม่ได้กดหยุดชั่วคราวและเล่นต่อ',
      verified: false,
      mode: 'runtime',
    },
    {
      id: 'yt_seek',
      category: 'youtube_video',
      name: 'เลื่อนช่วงเวลาวิดีโอ (Seek)',
      description: 'ทดสอบลากแถบเวลาบนเครื่องเล่น YouTube มาตรฐาน',
      status: 'not_tested',
      result: 'ต้องทดสอบและบันทึกผลด้วยตนเอง',
      verified: false,
      mode: 'manual',
    },
    {
      id: 'yt_volume',
      category: 'youtube_video',
      name: 'ปรับระดับเสียง / ปิดเสียงบนเครื่องเล่น',
      description: 'ทดสอบควบคุมเสียงผ่านแถบมาตรฐานของ YouTube',
      status: 'not_tested',
      result: 'ต้องทดสอบและบันทึกผลด้วยตนเอง',
      verified: false,
      mode: 'manual',
    },
    {
      id: 'yt_playback_errors',
      category: 'youtube_video',
      name: 'ตรวจจับข้อผิดพลาด (ปิดฝัง / ถูกลบ / ส่วนตัว / จำกัดอายุ)',
      description: 'จับรหัสข้อผิดพลาดจริง 2, 5, 100, 101, 150 จาก YouTube onError',
      status: 'not_tested',
      result: 'ลองเพิ่มวิดีโอที่ปิดการฝังหรือไม่มีอยู่จริงเพื่อทดสอบ onError',
      verified: false,
      mode: 'manual',
    },

    // B. YouTube Playlist
    {
      id: 'pl_url_parsing',
      category: 'youtube_playlist',
      name: 'แยก Playlist ID จากลิงก์ YouTube',
      description: 'รองรับ playlist?list= และ watch?v=...&list= โดยไม่ใช้ YouTube Data API',
      status: 'not_tested',
      result: 'รอการรันชุดทดสอบอัตโนมัติ',
      verified: false,
      mode: 'auto',
    },
    {
      id: 'pl_player_init',
      category: 'youtube_playlist',
      name: 'โหลดเครื่องเล่นเพลย์ลิสต์ YouTube',
      description: 'เริ่มต้น player ด้วย listType: playlist และ list: PLAYLIST_ID',
      status: 'not_tested',
      result: 'ยังไม่ได้เปิดรายการเพลย์ลิสต์ในเครื่องเล่น',
      verified: false,
      mode: 'runtime',
    },
    {
      id: 'pl_playback',
      category: 'youtube_playlist',
      name: 'เล่นวิดีโอภายในเพลย์ลิสต์',
      description: 'ยืนยันว่าเพลย์ลิสต์สาธารณะเริ่มเล่นจริงใน IFrame',
      status: 'not_tested',
      result: 'ต้องกดเล่นเพลย์ลิสต์สาธารณะด้วยตนเอง',
      verified: false,
      mode: 'manual',
    },
    {
      id: 'pl_item_switch',
      category: 'youtube_playlist',
      name: 'เปลี่ยนเพลง/คลิปถัดไปในเพลย์ลิสต์',
      description: 'ทดสอบปุ่ม Next/Previous หรือเมนูเพลย์ลิสต์ภายในเครื่องเล่น YouTube',
      status: 'not_tested',
      result: 'ต้องทดสอบและบันทึกผลด้วยตนเอง',
      verified: false,
      mode: 'manual',
    },
    {
      id: 'pl_unavailable',
      category: 'youtube_playlist',
      name: 'จัดการเพลย์ลิสต์ที่ถูกลบหรือเป็นส่วนตัว',
      description: 'แสดงข้อความภาษาไทยชัดเจนพร้อมปุ่มลองใหม่และเปิดบน YouTube',
      status: 'not_tested',
      result: 'ต้องทดสอบด้วยเพลย์ลิสต์ส่วนตัวหรือ ID ที่ไม่มีอยู่จริง',
      verified: false,
      mode: 'manual',
    },

    // C. Focus Integration
    {
      id: 'focus_coexist',
      category: 'focus_integration',
      name: 'ตัวจับเวลาและเครื่องเล่น YouTube แสดงร่วมกันได้',
      description: 'วางแบบ split-screen บนเดสก์ท็อปและซ้อนแนวตั้งบนมือถือ',
      status: 'not_tested',
      result: 'เปิดหน้า YouTube Focus เพื่อยืนยันขนาดและการแสดงผลจริง',
      verified: false,
      mode: 'runtime',
    },
    {
      id: 'focus_independent',
      category: 'focus_integration',
      name: 'Timer ไม่บังคับเล่น/หยุด YouTube โดยไม่ตั้งใจ',
      description: 'กดเริ่ม/พักตัวจับเวลาแล้วสถานะ YouTube ต้องไม่เปลี่ยนอัตโนมัติ',
      status: 'not_tested',
      result: 'ต้องทดสอบระหว่างเปิดคลิปในหน้า YouTube Focus',
      verified: false,
      mode: 'manual',
    },
    {
      id: 'focus_visible_player',
      category: 'focus_integration',
      name: 'เครื่องเล่น YouTube แสดงให้เห็นตลอดเวลา (ไม่ซ่อน)',
      description: 'ไม่มีการซ่อน iframe หรือดึงเสียงออกเล่นเบื้องหลัง',
      status: 'not_tested',
      result: 'ตรวจสอบด้วยตนเองและผ่าน DOM check ในหน้า YouTube Focus',
      verified: false,
      mode: 'runtime',
    },
    {
      id: 'focus_mobile_layout',
      category: 'focus_integration',
      name: 'เลย์เอาต์มือถือ (>= 200×200 px ไม่ล้นแนวนอน)',
      description: 'ตรวจสอบความกว้าง viewport และขนาดกล่องเครื่องเล่นบนหน้าจอมือถือ',
      status: 'not_tested',
      result: 'รอการตรวจสอบในหน้าจอปัจจุบัน',
      verified: false,
      mode: 'auto',
    },
    {
      id: 'focus_tab_visibility',
      category: 'focus_integration',
      name: 'ความแม่นยำตัวจับเวลาเมื่อสลับแท็บ (Timestamp-based)',
      description: 'ตรวจจับ Page Visibility API และคำนวณเวลาจาก endTimeMs จริง',
      status: 'not_tested',
      result: 'รอการรันทดสอบหรือสลับแท็บจริง',
      verified: false,
      mode: 'auto',
    },

    // D. Local MP3
    {
      id: 'mp3_import',
      category: 'mp3',
      name: 'นำเข้าและตรวจสอบไฟล์ MP3 (จำกัด 25 MB)',
      description: 'ตรวจประเภทไฟล์ ขนาด และ magic bytes (ID3 / MPEG sync)',
      status: 'not_tested',
      result: 'ลองนำเข้าไฟล์ MP3 จากเครื่องในหน้าเพลง MP3',
      verified: false,
      mode: 'runtime',
    },
    {
      id: 'mp3_idb_storage',
      category: 'mp3',
      name: 'บันทึกและอ่าน Blob จาก IndexedDB',
      description: 'ทดสอบเขียน-อ่าน-ลบ Blob ขนาดจริงบน IndexedDB ของเบราว์เซอร์นี้',
      status: 'not_tested',
      result: 'รอการรันทดสอบ IndexedDB อัตโนมัติ',
      verified: false,
      mode: 'auto',
    },
    {
      id: 'mp3_playback',
      category: 'mp3',
      name: 'เล่นไฟล์ MP3 ผ่าน HTMLAudioElement',
      description: 'ยืนยันการเล่นไฟล์เสียงจริงโดยไม่เกี่ยวข้องกับ YouTube',
      status: 'not_tested',
      result: 'ต้องนำเข้าไฟล์ MP3 จริงแล้วกดเล่น',
      verified: false,
      mode: 'runtime',
    },
    {
      id: 'mp3_switch_track',
      category: 'mp3',
      name: 'สลับแทร็กเพลง MP3 และจัดลำดับเพลย์ลิสต์',
      description: 'เปลี่ยนเพลงก่อนหน้า/ถัดไปและเลื่อนลำดับเพลงในเพลย์ลิสต์ท้องถิ่น',
      status: 'not_tested',
      result: 'ต้องทดสอบเมื่อมีไฟล์ MP3 อย่างน้อย 2 เพลง',
      verified: false,
      mode: 'manual',
    },
    {
      id: 'mp3_volume',
      category: 'mp3',
      name: 'ปรับระดับเสียงและปิดเสียง (Mute) ของ MP3',
      description: 'ทดสอบควบคุมระดับเสียงใน HTMLAudioElement',
      status: 'not_tested',
      result: 'ต้องทดสอบขณะเล่นไฟล์ MP3 ในเครื่อง',
      verified: false,
      mode: 'runtime',
    },
    {
      id: 'mp3_refresh_persistence',
      category: 'mp3',
      name: 'คงอยู่หลังรีเฟรชหน้าเว็บ (Refresh Persistence)',
      description: 'โหลดไฟล์ MP3 ที่นำเข้าไว้กลับมาจาก IndexedDB หลังเปิดหน้าใหม่',
      status: 'not_tested',
      result: 'นำเข้า MP3 แล้วกดรีเฟรชหน้าเว็บเพื่อตรวจสอบการคงอยู่จริง',
      verified: false,
      mode: 'runtime',
    },
  ];
}

export function mergeStoredTests(stored: FeasibilityTestItem[]): FeasibilityTestItem[] {
  const defaults = createInitialFeasibilityTests();
  const byId = new Map(stored.map((item) => [item.id, item]));
  return defaults.map((def) => {
    const saved = byId.get(def.id);
    if (!saved) return def;
    return {
      ...def,
      status: saved.status,
      result: saved.result,
      errorInfo: saved.errorInfo,
      verified: saved.verified,
      updatedAt: saved.updatedAt,
    };
  });
}

export function summarizeTests(items: FeasibilityTestItem[]): Record<TestStatus, number> {
  return items.reduce(
    (acc, item) => {
      acc[item.status] += 1;
      return acc;
    },
    { passed: 0, failed: 0, limited: 0, not_tested: 0 }
  );
}
