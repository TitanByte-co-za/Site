const form=document.querySelector('#revenue-control');
form.addEventListener('submit',async event=>{
  event.preventDefault();
  const status=form.querySelector('[role=status]');
  try {
    const response=await fetch('/api/revenue/admin/controls',{
      method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify(Object.fromEntries(new FormData(form)))
    });
    if(!response.ok) throw Error('The control could not be updated.');
    location.reload();
  } catch(error) { status.textContent=error.message; }
});
