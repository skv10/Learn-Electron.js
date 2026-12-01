window.child.hello();
window.child.onTick((t) => (document.getElementById('tick').textContent = new Date(t).toLocaleTimeString()));
