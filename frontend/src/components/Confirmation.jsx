import {createContext,useContext,useEffect,useRef,useState} from 'react';
import {ShieldCheck} from 'lucide-react';

const Confirmation=createContext(null);
export const useConfirm=()=>useContext(Confirmation);

export default function ConfirmationProvider({children}){
  const [request,setRequest]=useState(null);
  const pending=useRef(null);
  const modal=useRef(null);
  useEffect(()=>{
    if(request) modal.current.showModal();
  },[request]);
  useEffect(()=>()=>{pending.current?.(false);pending.current=null;},[]);
  function ask(message,action='Sahkan tindakan'){
    if(pending.current) return Promise.resolve(false);
    return new Promise(resolve=>{
      pending.current=resolve;
      setRequest({message,action});
    });
  }
  function finish(accepted){
    modal.current.close();
    pending.current?.(accepted);
    pending.current=null;
    setRequest(null);
  }
  return <Confirmation.Provider value={ask}>
    {children}
    {request && <dialog ref={modal} className="confirm-panel" aria-labelledby="confirm-title" aria-describedby="confirm-info"
      onCancel={e=>{e.preventDefault();finish(false);}}>
      <ShieldCheck size={27} className="text-indigo-500"/>
      <h2 id="confirm-title">Pengesahan tindakan</h2>
      <p id="confirm-info">{request.message}</p>
      <footer>
        <button type="button" onClick={()=>finish(false)}>Batal</button>
        <button type="button" className="primary" onClick={()=>finish(true)}>{request.action}</button>
      </footer>
    </dialog>}
  </Confirmation.Provider>;
}
