/* Aspeto: diz à página que área está aberta (cor de cada separador) e desenha o símbolo do bloco de abertura. Não mexe nos dados. */
(function () {
  var raiz = document.documentElement, abas = document.getElementById('tabs'), topo = document.querySelector('.page-head'), arte = null, atual = '';
  if (!abas) return;
  if (topo) { arte = document.createElement('div'); arte.className = 'arte'; arte.setAttribute('aria-hidden', 'true'); topo.appendChild(arte); }
  function pinta() {
    var b = abas.querySelector('[data-tab].active'), t = b ? b.getAttribute('data-tab') : '';
    if (t === atual) return; atual = t;
    if (t) raiz.setAttribute('data-area', t); else raiz.removeAttribute('data-area');
    if (arte) arte.innerHTML = t ? '<i></i><i></i><i></i>' + escadaIcon(t) : '';
  }
  new MutationObserver(pinta).observe(abas, { childList: true });
  /* Ao sair, a entrada volta à cor da casa */
  var entrada = document.getElementById('login');
  if (entrada) new MutationObserver(function () { if (!entrada.hidden) { atual = ''; raiz.removeAttribute('data-area'); if (arte) arte.innerHTML = ''; } }).observe(entrada, { attributes: true, attributeFilter: ['hidden'] });
  pinta();
})();
