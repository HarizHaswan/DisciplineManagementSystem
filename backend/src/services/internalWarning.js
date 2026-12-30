import { readFileSync } from 'node:fs';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';

export async function warningCopy({student,studentId,parent,programme,offence,occurredAt,location,
  reference,level,date,approved,reportId,ssdm,test}) {
  const doc=await PDFDocument.create();
  const page=doc.addPage([595,842]);
  const normal=await doc.embedFont(StandardFonts.Helvetica);
  const bold=await doc.embedFont(StandardFonts.HelveticaBold);
  const navy=rgb(.06,.15,.34), orange=rgb(.77,.27,.04);
  const logo=await doc.embedJpg(readFileSync(new URL('../assets/kv-arau-logo.jpg',import.meta.url)));
  page.drawImage(logo,{x:46,y:751,...logo.scaleToFit(215,70)});
  const line=y=>page.drawLine({start:{x:46,y},end:{x:549,y},color:navy,thickness:.7});
  const text=(value,x,y,size=11,font=normal,color=navy,width=549-x)=>{
    const str=String(value).replace(/\s+/g,' ').trim();
    const fitted=Math.min(size,size*width/Math.max(1,font.widthOfTextAtSize(str,size)));
    page.drawText(str,{x,y,size:fitted,font,color});
  };
  text('SULIT   /   UNIT DISIPLIN',341,796,11,bold);
  text(test?'UJIAN SISTEM   /   DALAMAN':'SALINAN DALAMAN',341,774,13,bold,orange);
  line(738);
  text(reference,46,716,11,bold);
  text('Tarikh cetakan asal   '+date,365,716,10);
  text('Kepada ibu bapa / penjaga',46,679);
  text(parent || 'Ibu bapa atau penjaga pelajar',46,660,12,bold);
  text('Tuan/Puan,',46,630);
  text('AMARAN BERTULIS  /  '+level.toUpperCase(),46,600,16,bold);
  text('Rekod dalaman KV Arau. Surat rasmi hendaklah dijana melalui SSDM MOEIS.',46,579,10,bold,orange);
  line(562);
  const rows=[['Nama pelajar',student],['No. pelajar',studentId],['Program',programme],
    ['Kejadian (MYT)',occurredAt],['Tempat',location],['Kesalahan',offence],
    ['Kelulusan PGB',approved],['Rujukan SSDM',ssdm || 'Belum direkodkan pada tarikh cetakan asal']];
  function wrap(value,size){
    const lines=[];
    let buf='';
    for(const char of String(value).replace(/\s+/g,' ').trim()){
      if(normal.widthOfTextAtSize(buf+char,size)>365){
        const cut=buf.lastIndexOf(' ')>0?buf.lastIndexOf(' '):buf.length;
        lines.push(buf.slice(0,cut));
        buf=buf.slice(cut).trimStart();
      }
      buf+=char;
    }
    return [...lines,buf];
  }
  let size=10, layout;
  do {
    layout=rows.map(([label,value])=>[label,wrap(value,size)]);
    if(layout.reduce((n,[,parts])=>n+parts.length*(size+2)+6,0)<=228) break;
    size-=0.5;
  } while(size>6);
  let y=540;
  for(const [label,parts] of layout){
    text(label,46,y,10,bold);
    for(const part of parts){text(part,176,y,size); y-=size+2;}
    y-=6;
  }
  line(y+4);
  text('Pihak kolej memohon kerjasama tuan/puan untuk membimbing pelajar supaya',46,y-20);
  text('tidak mengulangi kesalahan ini. Sila hubungi Unit Disiplin untuk sebarang pertanyaan.',46,y-37);
  text('Terima kasih atas kerjasama tuan/puan.',46,y-62);
  text('____________________________',46,y-115);
  text('Pengarah, Kolej Vokasional Arau',46,y-133,10,bold);
  line(164);
  text('AKUAN PENERIMAAN IBU BAPA / PENJAGA',46,143,11,bold);
  text('Saya mengakui penerimaan surat amaran rasmi SSDM bagi pelajar di atas.',46,122,10);
  text('Nama  _________________________    Tandatangan  __________________    Tarikh  ___________',46,88,10);
  line(58);
  text('KV ARAU    /    KES #'+reportId+'    /    '+reference,46,38,9,bold);
  text('SALINAN DALAMAN    •    1 / 1',395,38,9,bold);
  return Buffer.from(await doc.save());
}
