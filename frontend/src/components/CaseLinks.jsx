import {Link,useLocation} from 'react-router-dom';
import {ShieldCheck, ClipboardList, Mail} from 'lucide-react';
import {useAuth} from '../context/AuthContext';

export function casePath(path,id,student){
  const params=new URLSearchParams({id});
  if(student) params.set('student',student);
  return path+'?'+params;
}

export default function CaseLinks({id,student}){
  const {user}=useAuth();
  const {pathname}=useLocation();
  const routes=[
    ['/cases','Pengurusan kes',ShieldCheck,user.canReviewCases],
    ['/followup','Susulan & SOP',ClipboardList,user.canFollowUp],
    ['/warning-letters','Surat amaran',Mail,user.canFollowUp]
  ];
  return <nav className="case-links" aria-label={'Modul kes #'+id}>
    <b>Kes #{id}</b>
    {routes.map(([path,label,Icon,allowed])=>allowed && (path===pathname?
      <span key={path} aria-current="page"><Icon size={15}/>{label}</span>:
      <Link key={path} to={casePath(path,id,student)}><Icon size={15}/>{label}</Link>))}
  </nav>;
}
