// =========================================================
// drugInfo.js  (v2.7)
// What a medicine looks like, from its name and the catalog: form
// (tablet, capsule, syrup, drops, spray...), strength, generic and class.
// The form picks the picture shown next to the name. When the pharmacy
// uploaded a photo of the box it stocks, that photo is used instead.
// =========================================================
const { DRUGS, EGYPT_BRANDS, findDrug } = require('./catalog')

const FORMS = [
  ['spray', /nasal spray|spray/i], ['drops', /drops?\b/i], ['suspension', /suspension|syrup|elixir|solution|linctus/i],
  ['capsule', /capsule/i], ['chewable', /chewable/i], ['tablet', /tablet|\btab\b/i], ['cream', /cream|ointment|gel\b/i],
  ['mouthwash', /mouthwash|gargle|rinse/i], ['lozenge', /lozenge|pastille/i], ['inhaler', /inhaler|puff/i],
  ['injection', /injection|ampoule|vial|\bim\b|\biv\b/i], ['sachet', /sachet|powder/i],
]
const FORM_LABEL = { spray: 'Nasal spray', drops: 'Drops', suspension: 'Syrup / suspension', capsule: 'Capsule', chewable: 'Chewable tablet', tablet: 'Tablet', cream: 'Cream / ointment', mouthwash: 'Mouthwash', lozenge: 'Lozenge', inhaler: 'Inhaler', injection: 'Injection', sachet: 'Sachet', other: 'Medicine' }

const keyOf = (name) => String(name || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().slice(0, 120)

function formOf(name, route) {
  for (const [form, re] of FORMS) if (re.test(name)) return form
  if (/nasal/i.test(route || '')) return 'spray'
  if (/ear|eye|otic/i.test(route || '')) return 'drops'
  return 'other'
}

function strengthOf(name) {
  const m = String(name).match(/(\d+(?:\.\d+)?\s?(?:mg|mcg|µg|g|ml|%|iu)(?:\s?\/\s?\d*(?:\.\d+)?\s?(?:ml|g|dose|spray))?)/i)
  return m ? m[1].replace(/\s+/g, ' ') : null
}

// photoKeys: Set of drug_key values that have a photo
function info(name, { route = null, photoKeys = new Set() } = {}) {
  const brand = EGYPT_BRANDS.find((b) => b.brand.toLowerCase() === String(name).toLowerCase())
  const entry = findDrug(brand ? brand.catalog : name) || null
  const form = formOf(name + ' ' + (entry ? entry.name : ''), route || (entry && entry.route))
  const key = keyOf(name)
  const genericKey = entry ? keyOf(entry.name) : null
  const photoKey = photoKeys.has(key) ? key : genericKey && photoKeys.has(genericKey) ? genericKey : null
  return {
    name, generic: entry ? entry.generic : null, class: entry ? entry.class : null, catalogName: entry ? entry.name : null,
    form, formLabel: FORM_LABEL[form], strength: strengthOf(name) || (entry ? strengthOf(entry.name) : null),
    route: route || (entry && entry.route) || null, inCatalog: Boolean(entry),
    photoUrl: photoKey ? `/api/public/drug-photo/${encodeURIComponent(photoKey)}` : null,
  }
}

// Same medicine? (for pharmacy substitutes: same generic, e.g. a brand for the generic)
function sameGeneric(a, b) {
  const ia = info(a), ib = info(b)
  if (!ia.generic || !ib.generic) return null // unknown: cannot tell
  return ia.generic === ib.generic
}

module.exports = { info, keyOf, formOf, strengthOf, sameGeneric, FORM_LABEL, DRUG_COUNT: DRUGS.length }
