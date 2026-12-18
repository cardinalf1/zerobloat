"""Import real ISC PYQs (board + specimen) from the question-bank JSON into the Econ module.
Answers: official_answer if present, else MODEL[id] from pyq_answers.py. MCQ answer letter: MCQ_KEY[id] or parsed from official answer."""
import json,os,re
HERE=os.path.dirname(os.path.abspath(__file__))
BANK=os.path.join(HERE,'..','pyq','isc_class12_economics_chapterwise_2023_2027.json')
try: from pyq_answers import MODEL, MCQ_KEY
except ImportError: MODEL,MCQ_KEY={},{}
PC_EQ={'shutdown_point','break_even_point','normal_profit','supernormal_profit','short_run_equilibrium','short_run_losses','long_run_equilibrium','avc'}
PE={'producer_equilibrium','mr_mc','profit_maximisation'}
PARK_MM={'price_ceiling','price_floor','msp','minimum_support_price','price_legislation'}
def target(q):
    ch,t=q['primary_chapter'],set(q['topic_tags'])
    if ch=='concepts_of_production': return 'laws-of-returns'
    if ch=='cost_and_revenue': return 'cost-revenue'
    if ch=='main_market_forms_and_equilibrium':
        if t&PE: return 'producers-equilibrium'
        if t&PC_EQ: return 'pc-equilibrium'
        return 'market-forms'
    if ch=='market_mechanism' and not (t&PARK_MM): return 'pc-equilibrium'
    return None
def mdtable(t):
    h=t['headers'];rows=t['rows']
    return '| '+' | '.join(h)+' |\n|'+'---|'*len(h)+'\n'+'\n'.join('| '+' | '.join(str(c) for c in r)+' |' for r in rows)
def stem(q):
    s=''
    if q['context_passage']: s+='> '+q['context_passage'].replace('\n','\n> ')+'\n\n'
    if q['visual_reference']: s+='*Figure (described):* '+q['visual_reference']+'\n\n'
    if q['data_table']: s+=mdtable(q['data_table'])+'\n\n'
    s+=q['question_text']
    return s.strip()
def letter(q):
    if q['id'] in MCQ_KEY: return MCQ_KEY[q['id']]
    a=q['official_answer'] or ''
    m=re.match(r'\s*\(?([a-dA-D])[\).:\s]',a)
    return m.group(1).lower() if m else None
HOW={
 "MCQ":"Read every option. Eliminate the ones that contradict a definition or a curve relationship, then pick what's left.",
 "Assertion-Reason":"Step 1: is the Assertion true on its own? Step 2: is the Reason true on its own? Step 3: only if both are true, ask: does the Reason actually EXPLAIN the Assertion ('A because R')?",
 "Defend or Refute":"Say 'Defended' or 'Refuted' in the first word, then give ONE precise economic reason (law/curve/feature).",
 "True or False":"Write True/False first, then a one-line reason using the definition.",
 "Numerical":"Write the formula first (MC = TCₙ − TCₙ₋₁, AC = TC/Q, TFC = TC at Q = 0…), then a full table. Show units (₹).",
 "Differentiate":"Two-column table, same basis on each row (number of sellers, product, entry, demand curve, factor ratio, period…). One mark per correct pair.",
 "Diagram":"Label both axes, every curve, the equilibrium point and the output. Shade profit/loss areas. Then write 2–3 lines explaining the diagram.",
 "Scenario":"Step 1: name the concept/market form in one line. Step 2: quote the clue from the scenario that proves it (e.g. 'only two firms' → oligopoly). Step 3: link it to the feature.",
 "Case Study":"Answer only what's asked; lift clues from the passage ('small number of competitors', 'homogeneous product') and name the feature.",
 "Justify":"State the claim is correct, then the economic reason behind it.",
 "Table":"Look at what changes in the table: if only one factor changes → returns to a factor; if all change in the same ratio → returns to scale. Compute and quote numbers.",
 "Long Answer":"Structure: definition/statement → conditions or assumptions → diagram → explanation of each part. Match the mark split given in brackets.",
 "Short Answer":"2 marks = 2 distinct points or 1 point + explanation. Use exact textbook terms.",
}
def how(qt):
    for k,v in HOW.items():
        if k.lower() in qt.lower(): return v
    return HOW["Short Answer"]
def convert(q):
    src=f"ISC {q['year']} {'Board' if q['paper_type']=='board' else 'Specimen'} · Q{q['question_number']}{q['subpart'] or ''}"+(' (OR)' if q['is_or_option'] else '')
    off=q['official_answer']; sol=(('**Official answer:** '+off) if off else '') 
    if q['id'] in MODEL: sol=(sol+'\n\n' if sol else '')+('**Model answer:** ' if off else '')+MODEL[q['id']].strip()
    if not sol: sol='*Model answer coming soon.*'
    sol='**How to solve ('+q['question_type']+'):** '+how(q['question_type'])+'\n\n'+sol
    tags=list(q['topic_tags'])+['pyq',str(q['year']),q['paper_type']]
    base={"id":'pyq-'+q['id'].lower(),"marks":q['marks'],"stem":stem(q),"solution":sol,"tags":tags,"source":src,"pyq":True,"year":q['year'],"paper":q['paper_type'],"qtype":q['question_type']}
    if q['options']:
        keys=list(q['options'].keys());L=letter(q)
        opts=[q['options'][k] for k in keys]
        if L and L in keys: return dict(base,kind='mcq',options=opts,answer=keys.index(L))
        base['stem']+='\n\n'+'\n'.join(f'({k}) {v}' for k,v in q['options'].items())
        return dict(base,kind='short')
    return dict(base,kind='long' if q['marks']>=4 else 'short')
def apply(mod):
    if not os.path.exists(BANK):
        print('no PYQ bank at',BANK,'- building without past-paper questions'); return 0,0
    bank=json.load(open(BANK));chs={c['id']:c for c in mod['chapters']};parked=[];n=0
    for c in bank['chapters']:
        for q in c['questions']:
            t=target(q)
            if t: chs[t]['questions'].append(convert(q)); n+=1
            else: parked.append(q)
    json.dump({"note":"PYQs not in this module's 5 chapters; for future Econ modules.","questions":parked},open(os.path.join(HERE,'..','pyq','parked_for_other_modules.json'),'w'),ensure_ascii=False,indent=1)
    return n,len(parked)
