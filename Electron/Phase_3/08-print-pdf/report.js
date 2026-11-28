// Runs in the HIDDEN window. Waits for data from main, renders, reports back.
window.reportApi.onData(({ title, generated, rows }) => {
  const money = (n) => `₹${n.toLocaleString('en-IN')}`;
  const total = rows.reduce((s, r) => s + r.qty * r.price, 0);

  document.title = title; // used by the PDF header's <span class="title">
  document.getElementById('title').textContent = title;
  document.getElementById('meta').textContent = `Generated ${generated} · ${rows.length} rows`;
  document.getElementById('summary').innerHTML = `
    <div>Rows<b>${rows.length}</b></div>
    <div>Units<b>${rows.reduce((s, r) => s + r.qty, 0)}</b></div>
    <div>Revenue<b>${money(total)}</b></div>`;
  document.getElementById('rows').innerHTML = rows
    .map((r) => `<tr><td>${r.n}</td><td>${r.item}</td><td>${r.qty}</td><td>${money(r.price)}</td><td>${money(r.qty * r.price)}</td></tr>`)
    .join('');

  // Wait one frame so layout is done before main calls printToPDF.
  requestAnimationFrame(() => window.reportApi.rendered());
});
