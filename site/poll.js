/* Slide 4 uses an editable room estimate; QR visits do not affect it. */
(function () {
  'use strict';
  if (!document.getElementById('audiencePoll')) return;
  var names = ['vibe', 'high', 'low'];
  var inputs = names.map(function (name) { return document.getElementById('poll-' + name); });
  var totalInput = document.getElementById('poll-total');
  var storageKey = 'sbc-audience-percentages-v2';
  function valid(n) { return Number.isInteger(n) && n >= 0 && n <= 9999; }
  function read(input) { return input.value === '' || input.validity.badInput ? NaN : Number(input.value); }
  try {
    var saved = JSON.parse(localStorage.getItem(storageKey));
    if (saved && valid(saved.total) && Array.isArray(saved.counts) && saved.counts.length === 3 && saved.counts.every(valid)) {
      totalInput.value = saved.total;
      inputs.forEach(function (input, i) { input.value = saved.counts[i]; });
    }
  } catch (e) { /* The poll also works without storage. */ }
  function render() {
    var total = read(totalInput);
    var totalValid = valid(total);
    var counts = inputs.map(read);
    var hasError = !totalValid;
    totalInput.setAttribute('aria-invalid', String(!totalValid));
    names.forEach(function (name, i) {
      var ok = valid(counts[i]) && (!totalValid || counts[i] <= total);
      inputs[i].setAttribute('aria-invalid', String(!ok));
      hasError = hasError || !ok;
      var ready = totalValid && total > 0 && ok;
      var percent = ready ? counts[i] / total * 100 : 0;
      document.getElementById('count-' + name).textContent = ready ? Number(percent.toFixed(1)) + '%' : '·';
      document.getElementById('bar-' + name).style.width = percent + '%';
    });
    document.getElementById('poll-empty').hidden = totalValid && total > 0;
    document.getElementById('poll-error').hidden = !hasError;
    if (!hasError) {
      try { localStorage.setItem(storageKey, JSON.stringify({ total: total, counts: counts })); } catch (e) {}
    }
  }
  totalInput.addEventListener('input', render);
  inputs.forEach(function (input) {
    input.addEventListener('input', render);
    input.addEventListener('blur', function () {
      if (input.value === '' && !input.validity.badInput) { input.value = 0; render(); }
    });
  });
  document.getElementById('poll-reset').addEventListener('click', function () {
    inputs.forEach(function (input) { input.value = 0; });
    render();
  });
  render();
})();
