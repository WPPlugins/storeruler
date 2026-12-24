(() => {
  const config = window.StoreSuitI18n || { locale: 'en_US', messages: {} };
  window.StoreSuitT = (source, ...values) => {
    let text = config.messages?.[source] || source;
    // Numbered placeholders (%1$s, %2$d) take their own value, so a translation may reorder them (28 Oct 2026: 127 texts
    // showed "%1$s" on screen); plain %s go in turn. A placeholder with no value given stays for the caller's own replace().
    if (/%\d+\$[sd]/.test(text)) return text.replace(/%(\d+)\$[sd]/g, (all, n) => (values[n - 1] === undefined ? all : String(values[n - 1])));
    for (const value of values) text = text.replace('%s', String(value));
    return text;
  };
  // A text with a count: the singular source for exactly one, the plural source for any other count ("1 member", "0 members",
  // "2 members"), each translated through the catalog, with the count in the first %s. English, Turkish, German and Spanish,
  // StoreRuler's languages, all follow this two-form rule (nplurals=2; Turkish says both forms alike).
  window.StoreSuitTN = (one, other, count, ...values) => window.StoreSuitT(Number(count) === 1 ? one : other, count, ...values);
})();
