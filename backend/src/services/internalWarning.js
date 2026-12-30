import { readFileSync } from 'node:fs';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';

export async function warningCopy({student,studentId,parent,programme,offence,occurredAt,location,
  reference,level,date,approved,reportId,ssdm,test}) {
  const doc=await PDFDocument.create();
  const day=value=>value.slice(0,10).split('-').reverse().join('/');
  const hour=Number(occurredAt.slice(11,13));
  const time=String(hour%12||12).padStart(2,'0')+occurredAt.slice(13,16)+(hour>=12?' PM':' AM');
  const guardian=String(parent || '').trim();
  const known=guardian && !/^(penjaga|tiada|tidak diketahui|n\/a|null|unknown|[-.]+)$/i.test(guardian);
  let page=doc.addPage([595,842]);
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
  text('Ruj. kami   '+reference,46,716,10,bold);
  text('Tarikh cetakan asal   '+day(date),365,716,10);
  text('Kepada',46,692,10);
  const address=wrap(known?guardian:'Ibu bapa atau penjaga pelajar yang dinamakan di bawah',10,503,bold);
  address.forEach((part,i)=>text(part,46,676-i*12,10,bold));
  const shift=Math.max(0,address.length-2)*12;
  text('Tuan/Puan,',46,641);
  text('AMARAN BERTULIS',46,611-shift,16,bold);
  text('Peringkat dalaman   /   '+level,330,612-shift,10,bold);
  page.drawRectangle({x:46,y:572-shift,width:503,height:25,color:rgb(1,.96,.9)});
  text('Untuk rekod kolej sahaja. Surat amaran rasmi hendaklah dijana melalui SSDM MOEIS.',54,581-shift,10,bold,orange);
  text('Pengarah telah meluluskan amaran bertulis bagi kesalahan yang diperincikan di bawah.',46,550-shift,10);
  const rows=[['Nama pelajar',student],['No. pelajar',studentId],['Program',programme],
    ['Kejadian (MYT)',day(occurredAt)+' · '+time],['Tempat',location],['Kesalahan',offence],
    ['Kelulusan PGB',day(approved)],['Rujukan SSDM',ssdm || 'Belum direkodkan pada tarikh cetakan asal']];
  function wrap(value,size,width=365,font=normal){
    const lines=[];
    let buf='';
    for(const char of String(value).replace(/\s+/g,' ').trim()){
      if(font.widthOfTextAtSize(buf+char,size)>width){
        const cut=buf.lastIndexOf(' ')>0?buf.lastIndexOf(' '):buf.length;
        lines.push(buf.slice(0,cut));
        buf=buf.slice(cut).trimStart();
      }
      buf+=char;
    }
    return [...lines,buf];
  }
  let y=522-shift;
  function continuation(){
    page=doc.addPage([595,842]);
    text('SULIT   /   UNIT DISIPLIN     ·     '+reference,46,790,11,bold);
    text(test?'UJIAN SISTEM':'SALINAN DALAMAN',415,790,10,bold,orange);
    line(774);
    y=748;
  }
  for(const [label,value] of rows){
    const parts=wrap(value,10);
    if(y-13*parts.length<182) continuation();
    page.drawLine({start:{x:46,y:y+13},end:{x:549,y:y+13},color:rgb(.81,.85,.91),thickness:.5});
    text(label,46,y,10,bold);
    for(const part of parts){text(part,176,y,10);y-=13;}
    y-=6;
  }
  if(y<301) continuation();
  line(y+5);
  text('Pihak kolej memohon kerjasama tuan/puan untuk membimbing pelajar agar kesalahan ini',46,y-15,10);
  text('tidak berulang. Untuk penjelasan lanjut, sila hubungi Unit Disiplin, Kolej Vokasional Arau.',46,y-30,10);
  text('Terima kasih atas perhatian dan kerjasama tuan/puan.',46,y-51,10);
  text('Yang menjalankan amanah,',46,y-71,10);
  text('_________________________________',46,y-107,10);
  text('Pengarah, Kolej Vokasional Arau',46,y-122,10,bold);
  line(164);
  text('AKUAN PENERIMAAN IBU BAPA / PENJAGA',46,143,11,bold);
  text('Saya mengakui penerimaan surat amaran rasmi SSDM bagi pelajar di atas.',46,122,10);
  text('Nama  _________________________    Tandatangan  __________________    Tarikh  ___________',46,88,10);
  const pages=doc.getPages();
  pages.forEach((p,i)=>{
    page=p;
    line(58);
    text('KV ARAU    /    KES #'+reportId+'    /    '+reference,46,38,9,bold);
    text('SALINAN DALAMAN    •    '+(i+1)+' / '+pages.length,395,38,9,bold);
  });
  return Buffer.from(await doc.save());
}
