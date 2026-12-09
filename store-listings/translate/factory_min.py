"""Copy of the language factory's translator (zastech-apps tool/l10n/factory.py)."""
import glob, json, os, re, sys
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(os.path.dirname(HERE))

LANGS = {'ar': 'arb_Arab', 'bn': 'ben_Beng', 'de': 'deu_Latn', 'es': 'spa_Latn', 'fr': 'fra_Latn', 'hi': 'hin_Deva', 'id': 'ind_Latn',
         'ja': 'jpn_Jpan', 'ko': 'kor_Hang', 'pt': 'por_Latn', 'ru': 'rus_Cyrl', 'sw': 'swh_Latn', 'tr': 'tur_Latn', 'ur': 'urd_Arab',
         'vi': 'vie_Latn', 'zh': 'zho_Hans'}
BRANDS = ['zastech', 'WhatsApp', 'Pro', 'CSV', 'PDF', 'Excel', 'BOQ', 'BOM', 'IMEI', 'SKU', 'ID', 'H/L']
# Kept in English in every language so their meaning never changes (the owner's rule): license words.
BRANDS = sorted(BRANDS + ['License keys', 'license keys', 'License key', 'license key', 'Licenses', 'licenses', 'License', 'license'], key=len, reverse=True)
# Text built at run time that the extractor cannot see.
# Clearer English for short, ambiguous labels (the key stays the same).
HINT = {'Due': 'Payment due', 'Balance': 'Remaining balance', 'Closed': 'Account closed', 'Paid': 'Amount paid', 'Left': 'Amount left',
        'Ready': 'Report ready', 'Made': 'Quantity made', 'Used': 'Percent used', 'Unit': 'Unit of measure', 'Received': 'Amount received',
        'Net': 'Net amount', 'Number': 'Reference number', 'Plan': 'Payment plan', 'Booked': 'Booked unit', 'Sold': 'Sold unit',
        'Hold': 'Sale hold', 'Flag': 'Result flag', 'Age': 'Overdue age', 'Available': 'Available for sale', 'Total': 'Total amount',
        'Status': 'Current status', 'Active': 'Active account', 'Pending': 'Result pending', 'Running': 'Project running',
        'Planned': 'Scheduled', 'Completed': 'Completed work', 'Delivered': 'Report delivered', 'Registered': 'Patient registered',
        'Current': 'Not overdue', 'Cash': 'Cash payment', 'Cheque': 'Bank cheque', 'Overhead': 'Overhead cost', 'Margin': 'Profit margin',
        'Stock': 'Stock quantity', 'In stock': 'Quantity in stock', 'Short': 'Quantity short', 'Needed': 'Quantity needed', 'Fee': 'Transfer fee',
        'From': 'Transferred from', 'To': 'Transferred to', 'Free': 'Free of charge', 'More': 'More options', 'Save': 'Save changes'}

class Translator:
    def __init__(self, model):
        import ctranslate2
        from tokenizers import Tokenizer
        self.tr = ctranslate2.Translator(model, device='cpu', compute_type='int8', inter_threads=1, intra_threads=os.cpu_count() or 2)
        self.tok = Tokenizer.from_file(os.path.join(model, 'tokenizer.json'))

    def _run(self, texts, tgt):
        src = [['eng_Latn'] + self.tok.encode(t, add_special_tokens=False).tokens + ['</s>'] for t in texts]
        res = self.tr.translate_batch(src, target_prefix=[[tgt]] * len(src), beam_size=3, max_decoding_length=256, batch_type='tokens', max_batch_size=2048)
        out = []
        for r in res:
            toks = [t for t in r.hypotheses[0] if t not in (tgt, '</s>')]
            out.append(self.tok.decode([self.tok.token_to_id(t) for t in toks if self.tok.token_to_id(t) is not None]).strip())
        return out

    def translate(self, texts, code):
        """Protects {placeholders} and brand words as {0}, {1}... and checks they survive."""
        tgt = LANGS[code]
        prot, maps, tails = [], [], []
        for t in texts:
            tail = ''
            mt = re.search(r'\s*\((?:%s)\)$' % '|'.join(re.escape(b) for b in BRANDS), t)
            if mt: tail, t = mt.group(0), t[:mt.start()]
            tails.append(tail)
            t = HINT.get(t, t)
            m = {}
            def keep(x):
                k = '{%d}' % len(m); m[k] = x.group(0); return k
            p = re.sub(r'\{[a-z]+\}|\b(?:%s)\b' % '|'.join(re.escape(b) for b in BRANDS), keep, t)
            prot.append(p); maps.append(m)
        out = self._run(prot, tgt)
        result = []
        for t, p, m, o, tail in zip(texts, prot, maps, out, tails):
            if m and not all(k in o for k in m):  # a placeholder got lost: translate the pieces around it
                parts = re.split(r'(\{\d+\})', p)
                seg = [x for x in parts if x.strip() and not re.fullmatch(r'\{\d+\}', x)]
                tr = iter(self._run(seg, tgt)) if seg else iter([])
                o = ''.join(x if (not x.strip() or re.fullmatch(r'\{\d+\}', x)) else ' ' + next(tr) + ' ' for x in parts)
                o = re.sub(r'\s+', ' ', o).strip()
            for k, v in m.items():
                o = o.replace(k, v)
            result.append((o if o else t) + tail)
        return result

