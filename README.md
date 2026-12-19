# StudySpace — แอปจัดการการบ้านและวางแผนการเรียนส่วนตัว (ภาษาไทย)

StudySpace เป็นเว็บแอปพลิเคชันสำหรับ **จัดการการบ้านส่วนตัว รายวิชา ตารางเรียน บันทึก โหมดโฟกัส และสถิติการเรียน** ออกแบบภายใต้แนวคิด **Apple × Linear × Notion** โทนสีน้ำตาลกาแฟและครีม โดยยึดหลัก **Zero-Cost (ไม่มีค่าใช้จ่าย)** ไม่ใช้บัตรเครดิต ไม่ใช้ Firebase Storage ไม่ใช้ Cloud Functions และไม่เชื่อม API ของ AI

> *"รู้ว่าต้องทำอะไร รู้ว่าต้องทำเมื่อไร และมีสมาธิกับสิ่งที่อยู่ตรงหน้า"*

## ฟีเจอร์หลัก (10 หน้า)

1. **ภาพรวม** — ทักทายตามช่วงเวลา งานวันนี้ งานใกล้ถึงกำหนด งานเลยกำหนด งานที่เสร็จล่าสุด เปอร์เซ็นต์ความคืบหน้า และเวลาโฟกัส
2. **การบ้าน** — จัดการงานส่วนตัวครบวงจร (7 มุมมอง, ค้นหา, ตัวกรอง, งานย่อย, โน้ตส่วนตัว, แนบลิงก์ Google Drive, ทำสำเนา, แชร์เข้ากลุ่ม)
3. **ปฏิทิน** — รวมกำหนดส่งการบ้าน กิจกรรมส่วนตัว และนัดหมายกลุ่มเสริม (เขตเวลา `Asia/Bangkok`, ปี พ.ศ.)
4. **รายวิชา** — สร้าง/แก้ไขรายวิชาพร้อมสีและไอคอน และลบรายวิชาอย่างปลอดภัยโดยไม่ลบการบ้าน
5. **ตารางเรียน** — ตารางเรียนรายสัปดาห์เชื่อมสีกับรายวิชา
6. **บันทึก** — สมุดโน้ตส่วนตัวพร้อมเชื่อมรายวิชา/การบ้าน แนบลิงก์ Drive รองรับ Markdown Preview บันทึกอัตโนมัติ และเตือนเมื่อมีการแก้ไขที่ยังไม่บันทึก
7. **โหมดโฟกัส** — นับเวลาถอยหลัง (25/5, 50/10, กำหนดเอง), โหมด Lock-in เต็มหน้าจอซ่อนเมนูและปิดเสียงแจ้งเตือนในแอปชั่วคราว, เสียงบรรยากาศสังเคราะห์ด้วย Web Audio (ฝน/คาเฟ่/คลื่น)
8. **กลุ่มของฉัน (เสริม)** — กลุ่มเพื่อนส่วนตัวสำหรับแชร์การบ้าน ติ๊ก "ฉันทำเสร็จแล้ว" และพูดคุยแบบเรียลไทม์ พร้อมเชิญผ่านรหัส/ลิงก์/QR Code (จำกัด 50 คนต่อกลุ่ม)
9. **สถิติ** — กราฟเวลาโฟกัสรายสัปดาห์และสัดส่วนเวลาตามรายวิชา (รายวัน/รายสัปดาห์/รายเดือน)
10. **ตั้งค่า** — การแจ้งเตือนเบราว์เซอร์ Google Drive (ไม่บังคับ) ความเป็นส่วนตัว ออกจากระบบ และการจัดการบัญชี

## เทคโนโลยีหลัก

- **Frontend:** React 19, TypeScript, Tailwind CSS v4, Lucide Icons, Recharts, QRCode (สร้างบนเบราว์เซอร์)
- **Backend & Database:** Firebase Authentication, Cloud Firestore, Firestore Security Rules
- **Google Integration:** Google Sign-In และ Google Drive API (`https://www.googleapis.com/auth/drive.file` เท่านั้น) พร้อมทางเลือกวางลิงก์ Google Drive / Docs / Sheets / Slides ด้วยตนเอง
- **Local Features:** Web Audio API (เสียงบรรยากาศสังเคราะห์), Browser Notification API (เมื่อเปิดแท็บ), Web Share API, Clipboard API และ PWA Manifest

## การตั้งค่า Firebase (`studyspace-aea8a`)

1. ค่าการเชื่อมต่อเก็บใน `firebase-applet-config.json` (ห้ามใส่ secret ลับในโค้ดฝั่งเบราว์เซอร์)
2. **เปิดใช้งาน Email/Password Authentication (ทางเลือกเพิ่มเติมจาก Google Sign-In):**
   - เปิด [Firebase Console](https://console.firebase.google.com/) และเลือกโปรเจกต์ `studyspace-aea8a`
   - ไปที่ **Build → Authentication → Sign-in method** → เปิด **Email/Password**
   - ตรวจสอบ **Authorized domains** ให้มีโดเมนที่ใช้งานจริง
3. **Firestore Security Rules & Indexes:**
   - กฎความปลอดภัยอยู่ที่ `firestore.rules` (ใช้ `ownerId == uid` แยกข้อมูลส่วนตัวของผู้ใช้แต่ละคน และตรวจสอบสิทธิ์สมาชิกสำหรับกลุ่มเพื่อน)
   - Composite Index อยู่ที่ `firestore.indexes.json`

## การทำงานของ Google Drive (`drive.file`)

- ขอสิทธิ์ `https://www.googleapis.com/auth/drive.file` เฉพาะเมื่อผู้ใช้กดเชื่อมต่อ Google Drive เท่านั้น
- เก็บ OAuth access token ไว้เฉพาะในหน่วยความจำ (in-memory) ไม่บันทึกลง `localStorage`, `sessionStorage` หรือ Firestore
- **ข้อสำคัญ:** การวางลิงก์หรือแชร์งานเข้ากลุ่มใน StudySpace ไม่เปลี่ยนสิทธิ์ไฟล์ส่วนตัวบน Google Drive อัตโนมัติ เจ้าของไฟล์ต้องจัดการสิทธิ์การแชร์บน Google Drive ด้วยตนเอง

## คำสั่งที่ใช้ในการพัฒนาและตรวจสอบ

```bash
npm install
npm run lint
npm run build
npx --yes tsx --test src/utils/studyspace.test.ts src/utils/homework.test.ts
npx eslint firestore.rules
```

## ข้อจำกัดภายใต้แนวทาง Zero-Cost

- ไม่ใช้ Firebase Storage, Cloud Functions, Cloud Scheduler หรือ AI API
- การแจ้งเตือนเบราว์เซอร์ทำงานได้เฉพาะขณะที่เปิดแท็บค้างไว้ ไม่รับประกันการส่ง Push เมื่อปิดแอป
- หากโควต้าใช้งานฟรีเต็ม ระบบจะแจ้งเตือนภาษาไทยโดยไม่เปิดใช้บริการแบบเสียเงินอัตโนมัติ
