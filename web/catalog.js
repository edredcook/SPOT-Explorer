'use strict';
// One place for the outputs the site offers, the units each one has in the
// published release, display rounding and the SPOT colours. Every unit names
// the released metric it reads. A few units are calculated from released
// means (mass per person where the release has no per-person output); those
// are marked `calculated`, show the mean only and are labelled on screen.
(function () {
  const finite = v => typeof v === 'number' && Number.isFinite(v);
  const O = id => ({family: 'outputs', id});
  const P = id => ({family: 'processes', id});
  const C = id => ({family: 'coefficients', id});

  // Unit kinds decide rounding and wording.
  const mass = (metric, extra) => ({unit: 'mass', label: 'Mass', suffix: 't/year', kind: 'mass', metric, ...extra});
  const perPersonDay = metric => ({unit: 'per_person', label: 'Per person', suffix: 'kg/person/day', kind: 'rate', metric});
  const perPersonYear = metric => ({unit: 'per_person', label: 'Per person', suffix: 'kg/person/year', kind: 'rate', metric});
  // Calculated: released mean mass (t/year) × 1,000 ÷ released population.
  const perPersonCalc = from => ({unit: 'per_person', label: 'Per person', suffix: 'kg/person/year', kind: 'rate', calculated: true, from});
  const pct = (unit, label, metric) => ({unit, label, suffix: '%', kind: 'pct', metric});
  const people = metric => ({unit: 'people', label: 'People', suffix: 'people', kind: 'people', metric});
  const missing = (unit, label) => ({unit, label, missing: true});

  const GROUPS = [
    {id: 'generation', label: 'Waste generated', outputs: [
      {id: 'msw', label: 'MSW generated', units: [mass(O('wg')), perPersonDay(O('wg_per_cap'))]},
      {id: 'plastic', label: 'Plastic waste generated', units: [mass(O('pwg')), perPersonDay(O('pwg_per_cap')), pct('pct_msw', '% of MSW generated', C('C0'))]},
      {id: 'rigid', label: 'Rigid plastic waste generated', units: [mass(O('rigid_pwg')), perPersonCalc(O('rigid_pwg')), pct('pct_plastic', '% of plastic waste generated', C('C0a'))]},
      {id: 'flexible', label: 'Flexible plastic waste generated', units: [mass(O('flex_pwg')), perPersonCalc(O('flex_pwg')), missing('pct_plastic', '% of plastic waste generated')]},
    ]},
    {id: 'management', label: 'MSW management', outputs: [
      {id: 'coverage', label: 'Collection coverage', units: [pct('pct_gen', '% of MSW generated, excluding litter', O('col_cov_pct_gen_exc_lit')), mass(P('P5'), {label: 'Mass collected'}), perPersonCalc(P('P5'))]},
      {id: 'uncollected', label: 'Uncollected waste', units: [pct('pct_gen', '% of MSW generated', O('uncol_em_pct_gen')), mass(P('P4')), perPersonCalc(P('P4'))]},
      {id: 'controlled', label: 'Controlled disposal', units: [pct('pct_gen', '% of MSW generated', O('cont_disp_pct_gen')), pct('pct_disp', '% of MSW disposed', O('cont_disp_pct_disp')), mass(P('P11')), perPersonCalc(P('P11'))]},
      {id: 'uncontrolled', label: 'Uncontrolled disposal', units: [pct('pct_gen', '% of MSW generated', O('uncont_disp_pct_gen')), pct('pct_disp', '% of MSW disposed', O('uncont_disp_pct_disp')), mass(P('P10')), perPersonCalc(P('P10'))]},
      {id: 'compost', label: 'Composting or AD', units: [pct('pct_gen', '% of MSW generated', O('compost_pct_gen')), mass(P('P12i')), perPersonCalc(P('P12i'))]},
      {id: 'incineration', label: 'Incineration', units: [pct('pct_gen', '% of MSW generated', O('incin_pct_gen')), mass(P('P12ii')), perPersonCalc(P('P12ii'))]},
      {id: 'recycling', label: 'Collected for recycling', units: [pct('pct_gen', '% of MSW generated', O('recy_pct_gen')), mass(P('P13')), perPersonCalc(P('P13'))]},
      {id: 'sdg', label: 'Managed in controlled facilities (SDG 11.6.1)', units: [pct('pct_gen', '% of MSW generated', O('man_cont_pct_gen'))]},
      {id: 'mismanaged', label: 'Mismanaged MSW', units: [mass(P('P100')), perPersonCalc(P('P100')), missing('pct_gen', '% of MSW generated')]},
      {id: 'msw_burned', label: 'MSW open burned', units: [mass(O('open_burn_MSW')), perPersonCalc(O('open_burn_MSW')), pct('pct_gen', '% of MSW generated', O('open_burn_MSW_pct_gen'))]},
    ]},
    {id: 'plastic_emissions', label: 'Plastic emissions', outputs: [
      {id: 'plas_em', label: 'Plastic emissions', plastic: true, units: [mass(O('plas_em')), perPersonYear(O('plas_em_per_cap')), pct('pct_pwg', '% of plastic waste generated', O('plas_em_pct_pwg'))]},
      {id: 'debris', label: 'Plastic released as debris', plastic: true, units: [mass(O('plas_debris_em')), perPersonYear(O('plas_debris_em_per_cap')), pct('pct_em', '% of plastic emissions', O('plas_debris_em_pct_em')), missing('pct_pwg', '% of plastic waste generated')]},
      {id: 'burned', label: 'Open burned plastic', plastic: true, units: [mass(O('plas_burn_em')), perPersonYear(O('plas_burn_em_per_cap')), pct('pct_em', '% of plastic emissions', O('plas_burn_em_pct_em')), missing('pct_pwg', '% of plastic waste generated')]},
      {id: 'litter', label: 'Emissions from litter', plastic: true, units: [mass(O('plas_litter_em')), perPersonCalc(O('plas_litter_em')), pct('pct_em', '% of plastic emissions', O('plas_litter_em_pct_em'))]},
      {id: 'uncol_em', label: 'Emissions from uncollected waste', plastic: true, units: [mass(O('plas_uncol_em')), perPersonCalc(O('plas_uncol_em')), pct('pct_em', '% of plastic emissions', O('plas_uncol_em_pct_em'))]},
      {id: 'collection_em', label: 'Emissions from the collection system', plastic: true, units: [mass(O('plas_collection_em')), perPersonCalc(O('plas_collection_em')), pct('pct_em', '% of plastic emissions', O('plas_collection_em_pct_em'))]},
      {id: 'disposal_em', label: 'Emissions from uncontrolled disposal', plastic: true, units: [mass(O('plas_disp_em')), perPersonCalc(O('plas_disp_em')), pct('pct_em', '% of plastic emissions', O('plas_disp_em_pct_em'))]},
      {id: 'recycling_em', label: 'Emissions from recycling rejects', plastic: true, units: [mass(O('plas_recy_em')), perPersonCalc(O('plas_recy_em')), pct('pct_em', '% of plastic emissions', O('plas_recy_em_pct_em'))]},
    ]},
    {id: 'air', label: 'Other emissions (open burning of plastic)', outputs: [
      {id: 'co2', label: 'Carbon dioxide (CO₂)', units: [mass(P('CO2_ob_plas')), perPersonCalc(P('CO2_ob_plas'))]},
      {id: 'co', label: 'Carbon monoxide (CO)', units: [mass(P('CO_ob_plas')), perPersonCalc(P('CO_ob_plas'))]},
      {id: 'so2', label: 'Sulphur dioxide (SO₂)', units: [mass(P('SO2_ob_plas')), perPersonCalc(P('SO2_ob_plas'))]},
      {id: 'nox', label: 'Nitrogen oxides (NOₓ)', units: [mass(P('NOx_ob_plas')), perPersonCalc(P('NOx_ob_plas'))]},
      {id: 'pm25', label: 'Fine particles (PM2.5)', units: [mass(P('PM2.5_ob_plas')), perPersonCalc(P('PM2.5_ob_plas'))]},
      {id: 'pm10', label: 'Particles (PM10)', units: [mass(P('PM10_ob_plas')), perPersonCalc(P('PM10_ob_plas'))]},
      {id: 'ec', label: 'Elemental carbon', units: [mass(P('EC_ob_plas')), perPersonCalc(P('EC_ob_plas'))]},
      // PCDD/F and dl-PCB TEQ are left out until the release confirms their unit.
    ]},
    {id: 'people', label: 'People', outputs: [
      {id: 'pickers', label: 'Waste pickers', units: [people(O('WP_no')), missing('pct_pop', '% of population')]},
      {id: 'no_collection', label: 'People without collection', units: [people(O('people_no_col')), missing('pct_pop', '% of population')]},
      {id: 'exposed', label: 'People exposed to open burning of plastic', units: [people(O('exp_ob'))]},
      {id: 'exposed_uncol', label: 'Exposed to burning of uncollected plastic', units: [people(O('exp_uncol_plas_ob'))]},
      {id: 'exposed_formal', label: 'Formal workers exposed at disposal sites', units: [people(O('exp_form_disp_plas_ob'))]},
      {id: 'exposed_informal', label: 'Informal recyclers exposed at disposal sites', units: [people(O('exp_IRS_disp_plas_ob'))]},
    ]},
  ];
  const OUTPUTS = new Map();
  for (const group of GROUPS) for (const output of group.outputs) OUTPUTS.set(output.id, {...output, group: group.id, groupLabel: group.label});
  const DEFAULT = {output: 'plas_em', unit: 'mass'};

  function output(id) { return OUTPUTS.get(id) || OUTPUTS.get(DEFAULT.output); }
  function source(spec) { return spec.metric || spec.from; }
  // Outputs are released for municipalities too; processes and coefficients
  // only for countries and regions.
  function available(spec, level) {
    if (!spec || spec.missing) return false;
    return level !== 'municipal' || source(spec).family === 'outputs';
  }
  function unitsFor(outputId, level) {
    return output(outputId).units.map(spec => ({...spec, available: available(spec, level)}));
  }
  function outputAvailable(outputId, level) { return output(outputId).units.some(spec => available(spec, level)); }
  // Keep the chosen unit when it still applies; otherwise the output's first.
  function resolve(outputId, unit, level) {
    const choices = unitsFor(outputId, level).filter(spec => spec.available);
    return choices.find(spec => spec.unit === unit) || choices[0] || null;
  }
  function unitLabel(spec) {
    if (!spec) return '';
    if (spec.kind === 'pct') return spec.label;
    return spec.label + ' (' + spec.suffix + ')' + (spec.calculated ? ', calculated' : '');
  }
  function title(outputId, spec) { return output(outputId).label + (spec ? ' · ' + (spec.kind === 'pct' ? spec.label : spec.suffix) : ''); }

  // Released statistics for one row, in the chosen unit. `v` holds the
  // released statistics (mean, p5, q1, median, q3, p95; null where the level
  // does not release one). A calculated unit keeps only the mean. World Bank
  // regions are not in the release: the server sums their means from their
  // countries and flags them `calculated`, with no other statistic.
  function statistics(v, spec, population) {
    const region = Boolean(v?.calculated);
    const empty = {mean: null, p5: null, q1: null, median: null, q3: null, p95: null, calculated: Boolean(spec?.calculated) || region, region};
    if (!v || !spec) return empty;
    if (spec.calculated) {
      const mean = finite(v.mean) && finite(population) && population > 0 ? v.mean * 1000 / population : null;
      return {...empty, mean};
    }
    if (region) return {...empty, mean: v.mean ?? null};
    return {mean: v.mean ?? null, p5: v.p5 ?? null, q1: v.q1 ?? null, median: v.median ?? null,
      q3: v.q3 ?? null, p95: v.p95 ?? null, calculated: false, region: false};
  }
  // Why a value has no range, in one sentence.
  const REGION_NOTE = 'World Bank regions are not in the release: their means are calculated from their countries’ released means, so they have no range.';
  // The UN has intermediate regions only in Sub-Saharan Africa and Latin
  // America and the Caribbean (the release adds the Channel Islands), so a map of them
  // shows every other country's subregion: each country once, adding up to the world.
  const INTERMEDIATE = 'UN Intermediate region';
  const INTERMEDIATE_NOTE = 'UN intermediate regions exist only in Sub-Saharan Africa and Latin America and the Caribbean; elsewhere countries show their UN subregion, so each is counted once.';
  const UNIT_NOTE = 'Calculated from the released mean and population; no uncertainty range.';
  function calculatedNote(stats) { return stats?.region ? REGION_NOTE : stats?.calculated ? UNIT_NOTE : ''; }
  function municipalStats(values) {
    return values ? {mean: values.mean, median: values.median, p5: values.low, p95: values.high, q1: values.q1 ?? null, q3: values.q3 ?? null} : null;
  }

  // Display rounding only; downloads keep full precision. A small value never
  // shows as a bare 0, so a known zero stays distinct from a small number.
  const grouped = new Intl.NumberFormat('en-GB', {maximumFractionDigits: 0});
  const twoDp = new Intl.NumberFormat('en-GB', {minimumFractionDigits: 2, maximumFractionDigits: 2});
  function format(value, kind) {
    if (!finite(value)) return 'Unavailable';
    if (value === 0) return '0';
    if (Math.abs(value) < 1e-9) return '≈ 0';
    if (kind === 'mass' || kind === 'people') return Math.abs(value) < 1 ? '< 1' : grouped.format(Math.round(value));
    return Math.abs(value) < .005 ? '< 0.01' : twoDp.format(value);
  }
  function withUnit(value, spec) {
    const text = format(value, spec?.kind);
    if (text === 'Unavailable' || !spec) return text;
    return spec.kind === 'pct' ? text + '%' : spec.kind === 'mass' ? text + ' t' : spec.kind === 'people' ? text + ' people' : text + ' ' + spec.suffix.replace('kg/', 'kg/');
  }
  // Short labels for legends and axes.
  function compact(value) {
    if (!finite(value)) return '–';
    const a = Math.abs(value), f = (v, d) => new Intl.NumberFormat('en-GB', {maximumFractionDigits: d}).format(v);
    if (a >= 1e9) return f(value / 1e9, 1) + 'bn';
    if (a >= 1e6) return f(value / 1e6, 1) + 'm';
    if (a >= 1e4) return f(value / 1e3, 0) + 'k';
    if (a >= 1e3) return f(value / 1e3, 1) + 'k';
    if (a >= 10) return f(value, 0);
    if (a >= 1) return f(value, 1);
    if (a === 0) return '0';
    return f(value, a >= .01 ? 2 : 4);
  }
  // Display names for groups: income codes spelt out, 'NA' explained. World
  // Bank regions say so, as some share a name with a UN region ('Sub-Saharan
  // Africa'); `plain` drops that where a list is already headed by scheme.
  const INCOME = {LIC: 'Low income', LMC: 'Lower middle income', UMC: 'Upper middle income', HIC: 'High income'};
  const WB = 'World Bank region';
  // Income groups, low to high, in the colours of Cottom, Cook & Velis 2024 (Nature): the income category picture
  // in Fig. 4 and the boxes of Fig. 3c, low income green, lower middle blue, upper middle purple and high income pink
  // (Ed, 6 Dec 2026). The hex values are Fig. 4's, read from its vector original.
  const INCOME_SCHEME = 'Income category';
  const INCOME_ORDER = ['LIC', 'LMC', 'UMC', 'HIC'];
  const INCOME_COLOURS = {LIC: '#92D33F', LMC: '#677DC7', UMC: '#AE7DC5', HIC: '#F36181'};
  // An income group's code (LIC, LMC, UMC or HIC) from the group or a row of it, whose name may be spelt out
  // (income-category:lic); null for any other place.
  function incomeCode(group) {
    if (group?.scheme !== INCOME_SCHEME) return null;
    const code = INCOME[group.name] ? group.name : String(group.id || '').split(':')[1]?.toUpperCase();
    return INCOME[code] ? code : null;
  }
  function groupName(group, plain) {
    if (!group) return '';
    if (group.scheme === 'Income category' && INCOME[group.name]) return INCOME[group.name];
    if (group.name === 'NA') return 'Not assigned (' + group.scheme + ')';
    if (group.scheme === WB && !plain) return group.name + ' (World Bank)';
    return group.name;
  }
  // Region schemes that countries can be filtered or coloured by. `field` is
  // the entity property holding the region's name.
  const REGION_SCHEMES = [{scheme: 'UN Region', field: 'region', label: 'UN regions'}, {scheme: WB, field: 'wb_region', label: 'World Bank regions'}];
  // Region filters store 'field:name', so a UN and a World Bank region with
  // the same name stay apart. 'all' keeps every country.
  function regionFilter(value) {
    if (!value || value === 'all') return () => true;
    const at = value.indexOf(':'), field = value.slice(0, at), name = value.slice(at + 1);
    return entity => entity?.[field] === name;
  }
  function fillRegionFilter(select, entities, allLabel = 'All regions') {
    select.replaceChildren(new Option(allLabel, 'all'));
    for (const {field, label} of REGION_SCHEMES) {
      const names = [...new Set(entities.map(e => e[field]))].filter(r => r && r !== 'NA').sort();
      if (!names.length) continue;
      const og = document.createElement('optgroup'); og.label = label;
      names.forEach(name => og.append(new Option(name, field + ':' + name))); select.append(og);
    }
  }
  // UN region colours from the SPOT palette, as the Compare and Charts tabs use them and the Maps tab's None view.
  const REGION_COLOURS = {Africa: '#F8941C', Americas: '#B84C97', Asia: '#58A9DC', Europe: '#5D9844', Oceania: '#698DBF'};
  // World Bank region colours from the SPOT palette: the yellow deepened so
  // points stay visible on white, and the two smallest-contrast pairs (South
  // Asia and Latin America, North America and East Asia) split by darkness.
  const WB_COLOURS = {'East Asia & Pacific': '#58A9DC', 'Europe & Central Asia': '#5D9844', 'Latin America & Caribbean': '#B84C97',
    'Middle East, North Africa, Afghanistan & Pakistan': '#D9AE17', 'North America': '#2F4B7C', 'South Asia': '#4A1F4F',
    'Sub-Saharan Africa': '#F8941C'};
  // Shorter names for chart labels, only where the released name is long
  // enough to crowd a chart's label column. Tooltips, popups, data tables and
  // downloads keep the released name.
  const SHORT_NAMES = {
    'Democratic Republic of the Congo': 'Dem. Rep. Congo',
    'Saint Vincent and the Grenadines': 'St Vincent & Grenadines',
    'Bonaire, Sint Eustatius and Saba': 'Caribbean Netherlands',
    'Latin America and the Caribbean': 'Latin America & Caribbean',
    'Middle East and North Africa': 'Middle East & North Africa',
    'Latin America & Caribbean (World Bank)': 'Latin Am. & Caribbean (WB)',
    'Middle East, North Africa, Afghanistan & Pakistan (World Bank)': 'MENA, Afg. & Pakistan (WB)',
  };
  const shortName = name => SHORT_NAMES[name] || String(name).replace(/ \(World Bank\)$/, ' (WB)');
  function ordinal(n) { const s = ['th', 'st', 'nd', 'rd'], v = n % 100; return n + (s[(v - 20) % 10] || s[v] || s[0]); }
  // Competition ranks on means (1, 1, 3); unavailable values are not ranked.
  function ranks(rows, value) {
    const sorted = rows.filter(row => finite(value(row))).sort((a, b) => value(b) - value(a));
    const out = new Map();
    sorted.forEach((row, i) => { out.set(row.id, i > 0 && value(sorted[i - 1]) === value(row) ? out.get(sorted[i - 1].id) : i + 1); });
    return {ranks: out, count: sorted.length};
  }

  // SPOT brand colours (SPOT_colours.pptx).
  const BRAND = {orange: '#F8941C', yellow: '#F3CE2F', green: '#5D9844', lightBlue: '#58A9DC', blue: '#698DBF', magenta: '#B84C97', lilac: '#C9B1D5'};
  // Sequential map scale built from the brand's warm colours, light to dark.
  const RAMP = ['#fbe6a2', '#f3ce2f', '#f8941c', '#b84c97', '#4a1f4f'];
  // Grey is kept for places with no released value; a zero takes RAMP[0].
  const MISSING = '#cdd0cc';
  // Emission sources, one colour each (as in Cottom et al. 2024, Fig. 4).
  const SOURCES = [
    {id: 'uncollected', label: 'Uncollected waste', colour: BRAND.orange, mass: {debris: ['P20a'], burned: ['P21a']}, pct: {debris: 'plas_uncol_deb_em_pct_em', burned: 'plas_uncol_ob_em_pct_em'}, total: 'plas_uncol_em'},
    {id: 'litter', label: 'Litter', colour: BRAND.yellow, mass: {debris: ['P2a'], burned: []}, pct: {debris: 'plas_litter_deb_em_pct_em', burned: null}, total: 'plas_litter_em'},
    {id: 'disposal', label: 'Uncontrolled disposal', colour: BRAND.magenta, mass: {debris: ['P19a'], burned: ['P17a']}, pct: {debris: 'plas_disp_deb_em_pct_em', burned: 'plas_disp_ob_em_pct_em'}, total: 'plas_disp_em'},
    {id: 'collection', label: 'Collection system', colour: BRAND.lightBlue, mass: {debris: ['P6a'], burned: []}, pct: {debris: 'plas_collection_deb_em_pct_em', burned: null}, total: 'plas_collection_em'},
    {id: 'recycling', label: 'Recycling rejects', colour: BRAND.green, mass: {debris: ['P31aa', 'P31ab', 'P33aa', 'P33ab'], burned: ['P30aa', 'P30ab', 'P32aa', 'P32ab']}, pct: {debris: ['plas_inf_deb_em_pct_em', 'plas_form_deb_em_pct_em'], burned: ['plas_inf_ob_em_pct_em', 'plas_form_ob_em_pct_em']}, total: 'plas_recy_em'},
  ];

  const api = {GROUPS, OUTPUTS, DEFAULT, output, unitsFor, outputAvailable, resolve, available, source, unitLabel, title,
    statistics, calculatedNote, REGION_NOTE, INTERMEDIATE, INTERMEDIATE_NOTE, municipalStats, format, withUnit, compact, ordinal, ranks, groupName, shortName, SHORT_NAMES, INCOME,
    INCOME_SCHEME, INCOME_ORDER, INCOME_COLOURS, incomeCode,
    WB, WB_COLOURS, REGION_COLOURS, REGION_SCHEMES, regionFilter, fillRegionFilter, BRAND, RAMP, MISSING, SOURCES, finite};
  if (typeof window !== 'undefined') window.SPOTCatalog = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();
