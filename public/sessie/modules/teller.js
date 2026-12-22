/* A small portable custom interaction: a number with a minus and a plus button.
   In the status `solution` it shows the correct response it gets from the player, and it takes no input
   unless the status is `interacting`. */
define(['qtiCustomInteractionContext'], function (ctx) {
  ctx.register({
    typeIdentifier: 'urn:citolab:pci:teller',
    getInstance: function (dom, configuration, state) {
      var bound = configuration.boundTo && configuration.boundTo[configuration.responseIdentifier];
      var correct = configuration.responseDeclaration && configuration.responseDeclaration.correctResponse;
      var value = bound && bound.base ? bound.base.integer : null;
      if (state) value = JSON.parse(state).value;
      if (configuration.status === 'solution') value = correct ? Number(correct.value) : null;

      var button = function (text, label, step) {
        var el = document.createElement('button');
        el.type = 'button';
        el.textContent = text;
        el.setAttribute('aria-label', label);
        el.disabled = !!configuration.status && configuration.status !== 'interacting';
        el.style.cssText = 'font: inherit; width: 2.5em; height: 2.5em';
        el.addEventListener('click', function () {
          value = Math.max(0, (value || 0) + step);
          show();
        });
        return el;
      };
      var output = document.createElement('output');
      output.style.cssText = 'display: inline-block; min-width: 3em; text-align: center';
      var show = function () { output.textContent = value === null || value === undefined ? '–' : value; };
      dom.append(button('−', 'Eén minder', -1), output, button('+', 'Eén meer', 1));
      show();

      configuration.onready({
        getResponse: function () {
          return value === null || value === undefined ? { base: null } : { base: { integer: value } };
        },
        getState: function () { return JSON.stringify({ value: value }); },
        oncompleted: function () {}
      });
    }
  });
});
