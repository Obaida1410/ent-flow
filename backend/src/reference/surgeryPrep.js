// =========================================================
// surgeryPrep.js
// "Before your surgery" checklists shown to the patient / parent and
// to the clinic team. General items apply to every operation; each
// procedure adds its own. Every item names its reference id
// (clinicalReferences.js) or 'clinic' for local clinic policy.
// The doctor can edit the list per patient before sharing it.
// =========================================================

const GENERAL = [
  { id: 'fast-food', group: 'Fasting', text: 'Stop solid food and milk 6 hours before the operation time (8 hours after fried or fatty food).', textAr: 'توقف عن الطعام الصلب والحليب قبل العملية بـ 6 ساعات (8 ساعات بعد الأكل المقلي أو الدسم).', ref: 'asa-fasting-2023' },
  { id: 'fast-clear', group: 'Fasting', text: 'Clear liquids (water, clear juice without pulp) are allowed until 2 hours before the operation.', textAr: 'السوائل الصافية (ماء، عصير بدون لب) مسموحة حتى ساعتين قبل العملية.', ref: 'asa-fasting-2023' },
  { id: 'fast-breastmilk', group: 'Fasting', text: 'Babies: breast milk until 4 hours before; infant formula until 6 hours before.', textAr: 'الرضع: الرضاعة الطبيعية حتى 4 ساعات قبل العملية، والحليب الصناعي حتى 6 ساعات.', ref: 'asa-fasting-2023', childOnly: true },
  { id: 'meds-list', group: 'Medicines', text: 'Bring all your current medicines (or their boxes) to the hospital.', textAr: 'أحضر كل أدويتك الحالية (أو علبها) معك للمستشفى.', ref: 'clinic' },
  { id: 'meds-blood-thinners', group: 'Medicines', text: 'Tell the doctor if you take aspirin, blood thinners or herbal supplements. Do not stop them on your own.', textAr: 'أخبر الطبيب إذا كنت تتناول الأسبرين أو مسيلات الدم أو مكملات عشبية، ولا توقفها من نفسك.', ref: 'clinic' },
  { id: 'labs', group: 'Tests', text: 'Complete the requested blood tests (blood count and clotting profile) and bring the results.', textAr: 'أكمل التحاليل المطلوبة (صورة دم وسيولة) وأحضر النتائج.', ref: 'clinic' },
  { id: 'illness', group: 'Health', text: 'Call the clinic if you get a fever, cough or cold in the week before surgery.', textAr: 'اتصل بالعيادة إذا أصبت بحرارة أو كحة أو برد في الأسبوع السابق للعملية.', ref: 'clinic' },
  { id: 'consent', group: 'Paperwork', text: 'Sign the consent form with the doctor. For a child, a parent or legal guardian must sign.', textAr: 'وقّع إقرار الموافقة مع الطبيب. للأطفال يجب أن يوقع الوالد أو الوصي القانوني.', ref: 'clinic' },
  { id: 'escort', group: 'On the day', text: 'Come with an adult who can take you home. Do not drive for 24 hours after anaesthesia.', textAr: 'احضر مع شخص بالغ يوصلك للمنزل. لا تقد السيارة لمدة 24 ساعة بعد التخدير.', ref: 'clinic' },
  { id: 'jewellery', group: 'On the day', text: 'Remove jewellery, make-up and nail polish. Wear loose, comfortable clothes.', textAr: 'انزع المجوهرات والمكياج وطلاء الأظافر، والبس ملابس واسعة ومريحة.', ref: 'clinic' },
]

const PROCEDURES = {
  Tonsillectomy: [
    { id: 'tons-pain', group: 'After surgery', text: 'Pain relief is ibuprofen and/or paracetamol as prescribed. Codeine must not be given to children under 12.', textAr: 'المسكنات: إيبوبروفين و/أو باراسيتامول حسب الوصفة. لا يُعطى الكودايين للأطفال أقل من 12 سنة.', ref: 'aao-tonsillectomy-2019' },
    { id: 'tons-bleed', group: 'Warning signs', text: 'Any fresh bleeding from the mouth or nose, even a small amount, needs urgent review: come to the hospital at once.', textAr: 'أي نزيف جديد من الفم أو الأنف ولو بسيط يحتاج مراجعة عاجلة: توجه للمستشفى فوراً.', ref: 'aao-tonsillectomy-2019' },
    { id: 'tons-fluids', group: 'After surgery', text: 'Drink plenty of fluids. Cold soft food is easier to swallow in the first days.', textAr: 'اشرب سوائل كثيرة. الأكل الطري البارد أسهل في البلع في الأيام الأولى.', ref: 'clinic' },
    { id: 'tons-days', group: 'After surgery', text: 'The risk of bleeding is highest in the first day and again around days 5 to 10. Answer the daily check-in in the app.', textAr: 'خطر النزيف أعلى في اليوم الأول ثم بين اليوم 5 و10. أجب على المتابعة اليومية في التطبيق.', ref: 'aao-tonsillectomy-2019' },
  ],
  Adenoidectomy: [
    { id: 'aden-nose', group: 'After surgery', text: 'A blocked nose and bad breath for a few days are expected.', textAr: 'انسداد الأنف ورائحة الفم لبضعة أيام أمر متوقع.', ref: 'clinic' },
    { id: 'aden-bleed', group: 'Warning signs', text: 'Fresh bleeding from the nose or mouth needs urgent review.', textAr: 'النزيف الجديد من الأنف أو الفم يحتاج مراجعة عاجلة.', ref: 'clinic' },
  ],
  Septoplasty: [
    { id: 'sept-blow', group: 'After surgery', text: 'Do not blow your nose for one week. Sneeze with the mouth open.', textAr: 'لا تنفث أنفك لمدة أسبوع، واعطس وفمك مفتوح.', ref: 'clinic' },
    { id: 'sept-head', group: 'After surgery', text: 'Sleep with your head raised on two pillows for the first nights.', textAr: 'نم ورأسك مرفوع على وسادتين في الليالي الأولى.', ref: 'clinic' },
    { id: 'sept-bleed', group: 'Warning signs', text: 'Heavy nosebleed that does not stop with 15 minutes of pressure: go to the emergency department.', textAr: 'نزيف أنفي غزير لا يتوقف بعد الضغط 15 دقيقة: توجه للطوارئ.', ref: 'aao-epistaxis-2020' },
  ],
  'FESS (endoscopic sinus surgery)': [
    { id: 'fess-irrigation', group: 'After surgery', text: 'Start saline nasal washes as instructed by your doctor.', textAr: 'ابدأ غسيل الأنف بالمحلول الملحي حسب تعليمات الطبيب.', ref: 'clinic' },
    { id: 'fess-eye', group: 'Warning signs', text: 'Swelling around the eye, double vision or a severe headache: contact the clinic immediately.', textAr: 'تورم حول العين أو زغللة أو صداع شديد: اتصل بالعيادة فوراً.', ref: 'clinic' },
  ],
  Tympanoplasty: [
    { id: 'tymp-dry', group: 'After surgery', text: 'Keep the operated ear completely dry until the doctor allows water.', textAr: 'حافظ على الأذن التي أجريت لها العملية جافة تماماً حتى يسمح الطبيب.', ref: 'clinic' },
    { id: 'tymp-fly', group: 'After surgery', text: 'Avoid flying, diving and heavy lifting until the review visit.', textAr: 'تجنب السفر بالطائرة والغوص ورفع الأثقال حتى موعد المراجعة.', ref: 'clinic' },
  ],
  'Myringotomy with ventilation tubes': [
    { id: 'tube-water', group: 'After surgery', text: 'Ask the doctor about water protection; some discharge in the first days can be normal.', textAr: 'اسأل الطبيب عن حماية الأذن من الماء؛ بعض الإفرازات في الأيام الأولى قد تكون طبيعية.', ref: 'aao-ome-2016' },
  ],
}

function checklistFor(procedure, { isChild = false } = {}) {
  const general = GENERAL.filter((item) => isChild || !item.childOnly)
  return [...general, ...(PROCEDURES[procedure] || [])].map((item) => ({ ...item, done: false }))
}

module.exports = { GENERAL, PROCEDURES, checklistFor }
