import {PDFDocument,StandardFonts,rgb,degrees} from 'pdf-lib';

export const dateMY=d=>new Date(d).toLocaleDateString('en-GB',{timeZone:'Asia/Kuala_Lumpur'});
export const timeMY=d=>new Date(d).toLocaleTimeString('en-US',{timeZone:'Asia/Kuala_Lumpur',hour:'2-digit',minute:'2-digit'});
export const sourceOptions=['Aduan','Media Massa','Media Sosial','SISPAA','Pihak Berkuasa','Ibu Bapa','Komuniti'];
export function office(){
  const get=k=>process.env['SOP_'+k]?.trim() || '';
  const code=get('SCHOOL_CODE'), jpn=get('JPN'), ppd=get('PPD'), destination=get('DESTINATION');
  const ready=Boolean(code && jpn && (destination==='PPD'?ppd:destination==='JPN'));
  return {code,jpn,ppd,destination,ready};
}

export async function lampiranPDF(data,files=[]){
  const {school,people,entries,day,prepared,verified,legacy,test}=data;
  const doc=await PDFDocument.create();
  const regular=await doc.embedFont(StandardFonts.Helvetica);
  const bold=await doc.embedFont(StandardFonts.HelveticaBold);
  const navy=rgb(.07,.16,.32), muted=rgb(.26,.35,.46), accent=rgb(.12,.3,.61);
  const light=rgb(.93,.95,.98), white=rgb(1,1,1), orange=rgb(.76,.27,.05);
  const mode=data.receipt?'SALINAN SELEPAS PENGHANTARAN':legacy?'REKOD TERDAHULU':verified?'DISAHKAN PGB':'DRAF';
  const tag=(test?'UJIAN SISTEM   /   ':'')+mode;
  const dateTime=d=>dateMY(d)+'  '+timeMY(d)+' MYT';
  const calendar=n=>dateMY(+new Date(data.occurredAt)+(n-1)*86400000);
  const current=entries.find(e=>e.day===day);
  let page,y;
  const rect=(x,top,w,h,color)=>page.drawRectangle({x,y:top-h,width:w,height:h,color});
  const draw=(s,x,top,size=10,font=regular,color=navy)=>page.drawText(String(s),{x,y:top,size,font,color});
  function wrap(value,width,size=10,font=regular){
    const lines=[];
    let buf='';
    for(const ch of String(value).replace(/\s+/g,' ').trim()){
      if(font.widthOfTextAtSize(buf+ch,size)>width){
        const space=buf.lastIndexOf(' ');
        const split=space>0?space:buf.length;
        lines.push(buf.slice(0,split));buf=buf.slice(split).trimStart();
      }
      buf+=ch;
    }
    return [...lines,buf];
  }
  function start(){
    page=doc.addPage([595,842]);
    rect(40,815,4,22,orange);
    draw('KV ARAU   /   SULIT   /   LAMPIRAN D',53,800,10,bold);
    draw(tag,555-bold.widthOfTextAtSize(tag,10),800,10,bold,orange);
    rect(40,784,515,1,navy);
    y=765;
  }
  function room(h){if(y-h<55)start();}
  function lines(parts,x=40,size=10,font=regular,color=navy){
    for(const part of parts){room(size+4);draw(part,x,y,size,font,color);y-=size+4;}
  }
  function line(value){lines(wrap(value,515));}
  function heading(num,label,space=72){
    room(space);y-=5;
    rect(40,y+9,515,23,light);rect(40,y+9,32,23,accent);
    draw(num,49,y-6,10,bold,white);draw(label,82,y-6,11,bold);y-=30;
  }
  function item(label,value){
    const parts=wrap(value,380);
    room(parts.length*14+3);
    draw(label,40,y,9,bold,muted);lines(parts,172);y-=3;
  }
  function columns(labels,values){
    const w=515/labels.length;
    const parts=values.map(v=>wrap(v||'—',w-16,9,bold));
    const h=31+12*Math.max(...parts.map(p=>p.length));
    room(h+10);
    labels.forEach((label,i)=>{
      const x=40+i*w;
      rect(x,y+8,w-2,h,light);
      draw(label,x+8,y-5,8,regular,muted);
      parts[i].forEach((v,j)=>draw(v,x+8,y-21-j*12,9,bold));
    });
    y-=h+5;
  }

  start();
  draw('Borang Pelaporan SOP 1:3:7',40,y-4,18,bold);draw('KES #'+data.id+'    /    HARI '+day,429,y-3,10,bold,accent);
  y-=26;
  columns(['Draf disediakan','Tarikh Hari '+day,'Pengesahan PGB','Penghantaran'],
    [data.draftedAt?dateMY(data.draftedAt):'Tiada rekod',calendar(day),verified?dateMY(verified.at):legacy?'Tiada rekod':'Belum disahkan',
     current?.sentAt?dateMY(current.sentAt+'+08:00'):'Belum direkodkan']);
  line('Assalamualaikum dan Salam Sejahtera');
  line(school.destination==='PPD'?'Pegawai Pendidikan Daerah':school.destination==='JPN'?'Pengarah Pendidikan Negeri':'Penerima belum disahkan');
  heading('01','Makluman segera dan maklumat sekolah');
  item('Nama JPN',school.jpn||'Belum disahkan');
  item('Nama PPD',school.ppd||(school.destination==='JPN'?'Tidak berkenaan':'Belum disahkan'));
  item('Nama dan kod sekolah','Kolej Vokasional Arau   /   '+(school.code||'Kod belum disahkan'));
  item('Tajuk kes / isu / aduan',data.title);
  heading('02','Maklumat kejadian');
  item('Tarikh dan masa',dateTime(data.occurredAt));
  item('Lokasi',data.location);
  heading('03','Maklumat individu terlibat',105);
  const widths=[105,184,99,127];
  function tableRow(values,header=false){
    const font=header?bold:regular;
    const parts=values.map((v,i)=>wrap(v,widths[i]-14,9,font));
    const h=10+Math.max(...parts.map(a=>a.length))*12;
    if(y-h<55){start();tableHeader();}
    let x=40;
    parts.forEach((a,i)=>{
      rect(x,y+8,widths[i]-1,h-1,header?navy:light);
      a.forEach((v,j)=>draw(v,x+7,y-6-12*j,9,font,header?white:navy));
      x+=widths[i];
    });
    y-=h;
  }
  function tableHeader(){tableRow(['Peranan / keputusan','Nama','No. KP','Tahun / tingkatan'],true);}
  if(legacy)line('Butiran individu pada tarikh penghantaran tidak diarkibkan.');
  else {
    tableHeader();
    for(const role of ['Mangsa','Pelaku','Pelajar disyaki','Tidak disahkan','Saksi']){
      const group=people.filter(p=>p.role===role);
      if(!group.length && ['Mangsa','Pelaku'].includes(role))tableRow([role,'Tiada rekod','—','—']);
      for(const p of group){
        const detailed=['Mangsa','Pelaku'].includes(role);
        tableRow([role,p.name,detailed?p.ic||'Tiada rekod':'—',detailed?p.year:'—']);
      }
    }
  }
  const titles={1:'Pertama',3:'Ketiga',7:'Ketujuh'};
  for(const [index,n] of [1,3,7].entries()){
    const e=entries.find(x=>x.day===n);
    const groups=e?['chronology','actions','status'].map(key=>e[key].split(/\n+/).filter(t=>t.trim()).map(t=>wrap(t,489))):[];
    const needed=120+groups.flat().reduce((a,p)=>a+p.length*14+5,0);
    if(e && needed<680 && y-55<needed)start();
    heading('0'+(4+index),'Pelaporan Hari '+titles[n]+'     /     '+calendar(n),e?110:55);
    if(!e){line('Belum direkodkan');continue;}
    if(e.sentAt)item('Dihantar',dateTime(e.sentAt+'+08:00')+'   /   '+e.destination+'   /   '+e.reference);
    else if(verified)item('Tarikh pengesahan',dateTime(verified.at));
    else item('Status laporan','Draf untuk semakan PGB');
    groups.forEach((points,i)=>{
      room(42);draw(['Kronologi kes','Tindakan sekolah','Status terkini'][i],40,y,10,bold,accent);y-=16;
      points.forEach((parts,j)=>{
        room(Math.min(140,parts.length*14));draw((j+1)+'.',44,y,10,bold,muted);
        lines(parts,66);y-=4;
      });
      y-=5;
    });
  }
  heading('07','Sumber dan pengesahan',152);
  item('Sumber',data.source||'Tidak direkodkan');
  const missing=legacy?'Tidak direkodkan':'Belum disahkan';
  columns(['Disediakan oleh','Disahkan oleh'],[prepared?.name||'Tiada rekod',verified?.name||missing]);
  item('Penyedia',prepared?[prepared.position,data.draftedAt&&dateTime(data.draftedAt)].filter(Boolean).join('   /   '):'Tiada rekod');
  item('Pengesah',verified?'Pengarah   /   '+dateTime(verified.at):missing);
  heading('08','Lampiran sokongan');
  if(!files.length)line('Tiada fail disertakan.');
  const images=[];
  for(const [i,file] of files.entries()){
    item('Fail '+(i+1),file.fileName);
    await doc.attach(file.content,file.fileName,{mimeType:file.mime,description:'Bukti kejadian #'+file.id});
    if(data.pictures && file.mime.startsWith('image/'))images.push(file);
  }
  if(files.length)line('Buka panel lampiran pembaca PDF untuk mendapatkan fail asal.');
  if(!legacy)line('Sertakan laporan polis, gambar atau dokumen berkaitan semasa penghantaran kepada PPD/JPN.');
  for(const [i,file] of images.entries()){
    start();heading('09','Lampiran bukti bergambar    /    '+(i+1)+' daripada '+images.length);
    item('Nama fail',file.fileName);
    try{
      const b=file.content;
      if(file.mime==='image/png' && b.readUInt32BE(16)*b.readUInt32BE(20)>16000000)throw Error('image size');
      const image=file.mime==='image/png'?await doc.embedPng(b):await doc.embedJpg(Uint8Array.from(b));
      const scale=Math.min(495/image.width,(y-100)/image.height,1.5);
      const {width,height}=image.scale(scale);
      page.drawImage(image,{x:(595-width)/2,y:y-height-10,width,height});
    }catch{
      line('Pratonton gambar tidak tersedia. Rujuk fail asal yang dilampirkan.');
    }
  }
  doc.getPages().forEach((p,i)=>{
    page=p;
    if(!verified && !legacy)page.drawText('DRAF',{x:123,y:240,size:119,font:bold,color:accent,opacity:.085,rotate:degrees(36)});
    rect(40,46,515,1,light);
    draw('SULIT    /    KV ARAU    /    KES #'+data.id+'    /    HARI '+day,40,28,8,bold,muted);
    draw('Halaman '+(i+1)+' daripada '+doc.getPageCount(),444,28,9,bold,navy);
  });
  return Buffer.from(await doc.save());
}
