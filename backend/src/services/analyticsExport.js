import {PDFDocument,StandardFonts,rgb} from 'pdf-lib';

const navy='17275B';
const notes=[
  'Tarikh kejadian mengikut waktu Malaysia. Jumlah pelajar dan staf merujuk seluruh kolej.',
  'Satu kes dikira sekali. Rekod disiplin dikira bagi setiap pelajar yang disahkan.',
  'Rekod berulang ialah rekod selepas rekod pertama setiap pelajar dalam pilihan ini.',
  'SOP tepat masa = laporan tepat masa / laporan dihantar atau tertunggak.',
  'Trend hanya memaparkan tempoh dengan rekod. Tahap belum dinilai tidak dianggarkan.'
];
export async function exportReport(res,format,data){
  const when=new Date(data.generated).toLocaleString('en-GB',{timeZone:'Asia/Kuala_Lumpur'})+' MYT';
  const sections=[['Ringkasan',data.summary],...Object.entries(data.sections).map(([name,rows])=>[name,rows.map(r=>[r.name,r.count])])];
  const title='Kolej Vokasional Arau   /   Analisis Kesalahan';
  const file='KV-Arau-Analisis-'+when.slice(0,10).replaceAll('/','-')+'.'+format;
  const description=[when,data.filters,'SOP tepat masa   '+data.onTime+' / '+data.due,...notes];
  if(format==='xlsx'){
    const {default:ExcelJS}=await import('exceljs');
    const book=new ExcelJS.Workbook();
    const sheet=book.addWorksheet('Analisis',{views:[{state:'frozen',ySplit:3}]});
    sheet.columns=[{width:82},{width:18}];
    sheet.pageSetup={fitToPage:true,fitToWidth:1,fitToHeight:0};
    function header(name,value=''){
      const row=sheet.addRow([name,value]);
      row.height=24;
      row.eachCell(c=>{
        c.fill={type:'pattern',pattern:'solid',fgColor:{argb:'FF'+navy}};
        c.font={bold:true,color:{argb:'FFFFFFFF'}};
        c.alignment={vertical:'middle'};
      });
    }
    header(title,'SULIT');
    for(const text of description){
      const row=sheet.addRow([text]);
      sheet.mergeCells(row.number,1,row.number,2);
      row.getCell(1).alignment={wrapText:true};
      row.height=18*Math.ceil(text.length/85);
    }
    for(const [name,rows] of sections){
      header(name,'Nilai');
      for(const [label,count] of rows.length?rows:[['Tiada data',0]]){
        const row=sheet.addRow([label,count]);
        row.height=19*Math.ceil(label.length/70);
        row.getCell(1).alignment={wrapText:true};
        row.getCell(2).font={bold:true,color:{argb:'FF204B9D'}};
      }
    }
    const bytes=await book.xlsx.writeBuffer();
    return res.attachment(file).send(Buffer.from(bytes));
  }
  const pdf=await PDFDocument.create();
  const plain=await pdf.embedFont(StandardFonts.Helvetica);
  const bold=await pdf.embedFont(StandardFonts.HelveticaBold);
  const ink=rgb(.08,.16,.34),blue=rgb(.12,.29,.61);
  let page,y;
  function write(value,x,size=10,font=plain,color=ink){
    page.drawText(String(value),{x,y,font,size,color});
  }
  function start(){
    page=pdf.addPage([595,842]);y=796;
    write(title,40,16,bold);write('SULIT',516,10,bold);y-=22;
    write(when,40,9);y-=22;
  }
  function lines(value){
    const parts=[''];
    for(const ch of String(value).replace(/\s+/g,' ')){
      if(plain.widthOfTextAtSize(parts.at(-1)+ch,10)>438) parts.push('');
      parts[parts.length-1]+=ch;
    }
    return parts;
  }
  start();
  for(const text of description.slice(1)){
    for(const line of lines(text)){write(line,40);y-=14;}
  }
  for(const [name,rows] of sections){
    function heading(){
      y-=10;
      page.drawRectangle({x:40,y:y-6,width:515,height:22,color:ink});
      write(name,48,11,bold,rgb(1,1,1));y-=22;
    }
    const needed=32+rows.reduce((n,[label])=>n+14*lines(label).length+4,0);
    if(y<110 || (needed<700 && y-needed<45)) start();
    heading();
    for(const [label,count] of rows.length?rows:[['Tiada data',0]]){
      const parts=lines(label);
      if(y-parts.length*14<45){start();heading();}
      write(count,500,10,bold,blue);
      for(const part of parts){write(part,48);y-=14;}
      y-=4;
    }
  }
  for(const [i,p] of pdf.getPages().entries()){
    p.drawText('KV ARAU    /    UNIT DISIPLIN                                         SULIT                                          '+(i+1)+' / '+pdf.getPageCount(),{x:40,y:24,size:9,font:bold,color:ink});
  }
  return res.attachment(file).send(Buffer.from(await pdf.save()));
}
