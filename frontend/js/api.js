let token = sessionStorage.getItem('livroz.token');
export function definirToken(valor){token=valor;if(valor)sessionStorage.setItem('livroz.token',valor);else sessionStorage.removeItem('livroz.token');}
export function temToken(){return Boolean(token);}
export class ApiError extends Error{constructor(message,status,codigo){super(message);this.status=status;this.codigo=codigo;}}
export async function api(caminho,{method='GET',body,signal,headers={}}={}){let r;const atual=token;try{r=await fetch('/api'+caminho,{method,signal,headers:{Accept:'application/json',...(body!==undefined?{'Content-Type':'application/json'}:{}),...(atual?{Authorization:`Bearer ${atual}`} :{}),...headers},...(body!==undefined?{body:JSON.stringify(body)}:{})});}catch(e){if(e.name==='AbortError')throw e;throw new ApiError('Não foi possível conectar ao servidor.',0);}
let dados;try{dados=await r.json();}catch{throw new ApiError('Resposta inválida do servidor.',r.status);}
if(!r.ok){if(r.status===401&&atual&&atual===token){definirToken(null);window.dispatchEvent(new Event('livroz:expirou'));}throw new ApiError(dados?.erro||'Falha na operação.',r.status,dados?.codigo);}return dados;}
