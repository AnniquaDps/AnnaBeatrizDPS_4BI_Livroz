(() => {
 const normal = s => s.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().trim();
 function montar(select) {
  const root = document.createElement('div'); root.className='ac';
  const chips=document.createElement('div'); chips.className='ac-chips';
  const input=document.createElement('input'); input.type='search'; input.placeholder='Pesquisar...'; input.autocomplete='off'; input.setAttribute('aria-label',select.labels[0]?.textContent.trim() || 'Pesquisar');
  const list=document.createElement('div'); list.className='ac-list'; list.id=select.id+'-resultados'; list.hidden=true; list.setAttribute('role','listbox');
  input.setAttribute('role','combobox'); input.setAttribute('aria-controls',list.id); input.setAttribute('aria-expanded','false'); input.setAttribute('aria-autocomplete','list');
  select.after(root); root.append(chips,input,list); select.hidden=true;
  let active=-1;
  function close(){list.hidden=true;input.setAttribute('aria-expanded','false');input.removeAttribute('aria-activedescendant');active=-1;}
  function change(){select.dispatchEvent(new Event('change',{bubbles:true}));}
  function sync(){input.disabled=select.disabled; select.required && !select.disabled ? input.setCustomValidity(select.value?'':'Selecione uma obra.') : input.setCustomValidity(''); chips.replaceChildren(); for(const o of select.selectedOptions){if(!o.value)continue; const b=document.createElement('button');b.type='button';b.textContent=o.text+' ×';b.disabled=select.disabled;b.setAttribute('aria-label','Remover '+o.text);b.onclick=()=>{o.selected=false;if(!select.multiple)select.value='';change();input.focus();};chips.append(b);} }
  function render(){if(select.disabled)return; list.replaceChildren();active=-1;input.removeAttribute('aria-activedescendant'); const matches=[...select.options].filter(o=>o.value&&!o.selected&&normal(o.text).includes(normal(input.value))); for(const o of matches.slice(0,8)){const b=document.createElement('button');b.type='button';b.id=list.id+'-'+list.children.length;b.setAttribute('role','option');b.setAttribute('aria-selected','false');b.tabIndex=-1;b.textContent=o.text;b.onmousedown=e=>e.preventDefault();b.onclick=()=>{if(!select.multiple)select.value=o.value;else o.selected=true;input.value='';change();close();input.focus();};list.append(b);} if(!matches.length){const p=document.createElement('p');p.textContent='Nenhum resultado disponível.';list.append(p);} else if(matches.length>8){const p=document.createElement('p');p.textContent='Digite mais para refinar a pesquisa.';list.append(p);} list.hidden=false;input.setAttribute('aria-expanded','true');}
  input.addEventListener('focus',render);input.addEventListener('input',render);input.addEventListener('keydown',e=>{const buttons=[...list.querySelectorAll('button')];if(e.key==='Escape'){close();return;}if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();if(list.hidden){render();return;}if(!buttons.length)return;active=(active+(e.key==='ArrowDown'?1:-1)+buttons.length)%buttons.length;buttons.forEach((b,i)=>b.setAttribute('aria-selected',String(i===active)));input.setAttribute('aria-activedescendant',buttons[active].id);buttons[active].scrollIntoView({block:'nearest'});}else if(e.key==='Enter'){e.preventDefault();if(!list.hidden&&active>=0)buttons[active]?.click();}});
  root.addEventListener('focusout',()=>setTimeout(()=>{if(!root.contains(document.activeElement))close();},0));select.addEventListener('change',sync);new MutationObserver(()=>{sync();if(!list.hidden)render();}).observe(select,{childList:true,subtree:true,attributes:true});sync();
 }
 document.addEventListener('DOMContentLoaded',()=>['id-obra','autores','categorias','editora'].forEach(id=>{const s=document.getElementById(id);if(s)montar(s);}));
})();
