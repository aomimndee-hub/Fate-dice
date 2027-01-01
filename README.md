# Fate Core Dice

ส่วนขยาย [Owlbear Rodeo](https://www.owlbear.rodeo/) สำหรับทอด 4dF ตามกติกา Fate Core

**ติดตั้ง:** เพิ่มส่วนขยายด้วยลิงก์ `https://aomimndee-hub.github.io/Fate-dice/manifest.json`

## ความสามารถ

- ทอด 4dF พร้อมทักษะ, modifier, invoke (ฟรี / Fate Point), reroll และกราฟโอกาสสำเร็จ
- เต๋า 3D บนหน้าจอทุกคน และโหมดทอดลับที่เห็นเฉพาะผู้ทอด
- สกินลูกเต๋า 7 แบบ แต่ละแบบมีเสียงกระทบ ฟิสิกส์ และเอฟเฟกต์ของตัวเอง ทุกคนเห็นสกินของผู้ทอย
- ประวัติการทอดแยกตามห้อง บันทึกแม้ปิดแผงอยู่ และปุ่ม "ตั้งรับ" จากการโจมตีของคนอื่น
- ชีตตัวละคร: Fate Points, aspects, ทักษะ, stunts, stress, consequences
- หน้าปาร์ตี้ และ GM ให้/หัก Fate Point ได้

## โครงสร้าง

| ไฟล์ | หน้าที่ |
|---|---|
| `shared.js` | กติกา, การตรวจข้อมูล (ไม่แตะ DOM / OBR) |
| `store.js` | localStorage และชีตใน player metadata |
| `background.js` | บันทึกประวัติ, รับ Fate Point, เปิดเต๋าบนหน้าจอ |
| `app.js`, `index.html`, `style.css` | แผงหลัก |
| `dice.html` | เต๋าฟิสิกส์ 3D |
| `skins.js` | ข้อมูลสกินทั้งหมด (เพิ่มสกินใหม่ที่นี่) |
| `fx.js`, `sfx.js` | ผิวเต๋าและอนุภาค, เสียงสังเคราะห์ |

ไม่มีขั้นตอน build ทดสอบด้วย `node --test`
