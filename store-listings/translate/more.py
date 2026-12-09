#!/usr/bin/env python3
"""Store listings for the apps not yet in Partner Center, in 17 languages, with no hand work.

    python3 tool/store/more.py [--model /path/to/nllb-ct2]

1. Builds the English listing of every app in more_source.json (exported from the site's own text).
2. Translates new text into the 16 other languages with the language factory (tool/l10n/factory.py,
   Meta NLLB-200 on CPU, offline). Translations are cached in i18n/<code>.json, so a rerun only
   translates what changed. App names and brand words stay in English.
3. Writes more_en.json; listings.py then merges everything into listings.json.
"""
import json, pathlib, re, sys

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent / "l10n"))

# Search terms: at most 7, 30 characters each, 21 words in total.
TERMS = {
    "car-showroom-manager": ["car dealer", "car showroom", "used cars", "vehicle stock", "dealer software", "car sales", "auto dealer"],
    "construction-cost-manager": ["construction", "contractor", "budget vs actual", "site expenses", "subcontractor", "boq", "project cost"],
    "data-quality-profiler": ["data quality", "csv checker", "data profiling", "excel cleanup", "duplicate rows", "data audit", "outliers"],
    "distribution-field-sales-manager": ["distribution", "order booking", "load sheet", "field sales", "distributor", "route sales", "collections"],
    "duplicate-payment-finder": ["duplicate payments", "accounts payable", "audit", "invoice check", "paid twice", "ap audit", "vendor bills"],
    "email-list-cleaner": ["email list", "email cleaner", "bounce", "mailing list", "email validation", "newsletter", "csv emails"],
    "event-banquet-hall-manager": ["banquet hall", "marriage hall", "event booking", "hall booking", "catering", "events", "venue"],
    "fleet-transport-manager": ["fleet", "transport", "trucks", "fuel log", "vehicle maintenance", "trips", "logistics"],
    "gym-fitness-manager": ["gym", "fitness club", "membership", "renewals", "check-in", "gym software", "trainer"],
    "hotel-guesthouse-manager": ["hotel", "guesthouse", "booking", "front desk", "pms", "room booking", "hostel"],
    "hr-attendance-manager": ["attendance", "payroll", "hr software", "leave", "overtime", "salary", "employees"],
    "installment-manager": ["installments", "instalment sales", "recovery", "collections", "dealer", "lease", "due dates"],
    "inventory-abc-planner": ["abc analysis", "inventory", "reorder point", "stock planning", "safety stock", "slow movers", "sku"],
    "journal-entry-tester": ["journal entries", "audit", "benford", "general ledger", "fraud", "auditor", "accounting"],
    "diagnostic-lab-manager": ["laboratory", "lab reports", "diagnostic lab", "test results", "pathology", "lab billing", "samples"],
    "manufacturing-production-manager": ["manufacturing", "bom", "production", "unit cost", "factory", "raw materials", "work orders"],
    "payroll-change-checker": ["payroll", "payroll audit", "pay run", "salary check", "hr", "payroll review", "variance"],
    "pii-scanner": ["pii", "personal data", "gdpr", "data privacy", "sensitive data", "compliance", "spreadsheet scan"],
    "real-estate-developer-manager": ["real estate", "property developer", "plot sales", "installments", "flats", "housing scheme", "bookings"],
    "recurring-charges-finder": ["subscriptions", "recurring charges", "bank statement", "budget", "expenses", "cancel", "spending"],
    "rental-property-manager": ["rent", "landlord", "tenants", "rent receipts", "arrears", "property manager", "lease"],
    "customer-rfm-segmenter": ["rfm", "customer segments", "churn", "loyalty", "marketing", "customer value", "retention"],
    "saas-metrics": ["saas metrics", "mrr", "churn", "cohorts", "stripe", "arr", "startup"],
    "timesheet-billing-analyzer": ["timesheet", "billable hours", "invoice", "time tracking", "utilization", "agency", "consultant"],
    "vendor-master-auditor": ["vendor master", "vendor audit", "fraud", "duplicate vendors", "accounts payable", "supplier list", "ap"],
    "auto-repair-workshop-manager": ["car workshop", "job card", "auto repair", "garage", "service history", "mechanic", "spare parts"],
}

TOOL_FOOTER = [
    ("FREE TO TRY, PAY ONCE", "Every check runs free and shows all results on screen. Pro is a one-time purchase with no subscription, and one license works in the browser, on Windows and on Android."),
    ("PRIVATE AND OFFLINE", "Your files are read on your own device. No account is needed and nothing is uploaded."),
    ("17 LANGUAGES", "English, Arabic, Urdu, Hindi, Bengali, Chinese, Spanish, French, Portuguese, Russian, German, Turkish, Indonesian, Japanese, Korean, Swahili and Vietnamese."),
]

STD_FEATURES = ["Works offline; your data stays on your device", "17 languages, including Arabic and Urdu", "One license for browser, Windows and Android"]


def store_name(x):
    return x["name"] if x["kind"] == "software" else x["name"] + " – zastech"


def play_title(x):
    for t in (store_name(x), x["name"], x["name"].replace(" by zastech", "")):
        if len(t) <= 30:
            return t
    return x["name"].replace(" by zastech", "")[:30]


def english(x):
    feats = [f"{t}: {d}" for t, d in x["features"]]
    if x["kind"] == "tool":
        sections = [("What it does", feats), ("How it works", [f"{t}: {d}" for t, d in x.get("steps", [])]),
                    ("Free and Pro", x.get("free", []) + x.get("pro", [])[:1])]
        intro = x["lead"]
        features = [t for t, _ in x["features"]] + list(x.get("highlights", []))
    else:
        who = next((a for q, a in x.get("faq", []) if q.lower().startswith("who is it for")), "")
        intro = x["lead"] + ("\n\n" + who if who else "")
        sections = [("Features", feats)]
        features = [t for t, _ in x["features"]]
    sections = [(h, i) for h, i in sections if i]
    short = x["title"] if len(x["title"]) <= 80 else x["title"][:77].rsplit(" ", 1)[0] + "..."
    return dict(short=short, intro=intro, sections=sections, features=(features + STD_FEATURES)[:20],
                terms=TERMS[x["slug"]], whats_new="First release, in 17 languages.")


def sentences(text):
    """Splits a paragraph into sentences (translated one by one for better quality)."""
    return [s for s in re.split(r"(?<=[.!?])\s+(?=[A-Z0-9\"(])", text.strip()) if s]


def translate_entry(en, tr, code, cache):
    def T(texts):
        todo = [t for t in dict.fromkeys(texts) if t not in cache]
        if todo:
            for t, o in zip(todo, tr.translate(todo, code)):
                cache[t] = o
        return [cache[t] for t in texts]

    def para(p):
        return "\n\n".join(" ".join(T(sentences(b))) for b in p.split("\n\n"))

    def bullet(b):  # "Title: description" keeps its shape
        if ": " in b:
            h, d = b.split(": ", 1)
            return T([h])[0] + ": " + para(d)
        return para(b)

    return dict(short=para(en["short"]), intro=para(en["intro"]),
                sections=[(T([h])[0].upper() if code not in ("ar", "ur", "hi", "bn", "zh", "ja", "ko") else T([h])[0], [bullet(b) for b in i]) for h, i in en["sections"]],
                features=[bullet(f)[:200] for f in en["features"]],
                terms=[t for t in T(en["terms"]) if len(t) <= 30][:7] or en["terms"],
                whats_new=para(en["whats_new"]))


def main():
    src = json.loads((HERE / "more_source.json").read_text())
    apps = [dict(slug=x["slug"], kind=x["kind"], name=store_name(x), play_title=play_title(x),
                 category="Business", en=english(x)) for x in src]
    (HERE / "more_en.json").write_text(json.dumps(apps, ensure_ascii=False, indent=1) + "\n")
    if "--english-only" in sys.argv:
        return
    try:
        from factory_min import Translator, LANGS
    except ImportError:
        from factory import Translator, LANGS
    model = sys.argv[sys.argv.index("--model") + 1] if "--model" in sys.argv else "/home/claude/nllb"
    tr = Translator(model)
    only = sys.argv[sys.argv.index("--lang") + 1] if "--lang" in sys.argv else None
    for code in [only] if only else LANGS:
        path = HERE / "i18n" / f"{code}.json"
        path.parent.mkdir(exist_ok=True)
        data = json.loads(path.read_text()) if path.exists() else {"apps": {}}
        cache = data.setdefault("_cache", {})
        if "footer_tool" not in data:
            data["footer_tool"] = [[translate_entry(dict(short=h.title(), intro=t, sections=[], features=[], terms=[], whats_new=""), tr, code, cache)[k] for k in ("short", "intro")] for h, t in TOOL_FOOTER]
        for a in apps:
            if a["slug"] not in data["apps"]:
                data["apps"][a["slug"]] = translate_entry(a["en"], tr, code, cache)
        path.write_text(json.dumps(data, ensure_ascii=False, indent=1) + "\n")
        print(code, "done", flush=True)


if __name__ == "__main__":
    main()
