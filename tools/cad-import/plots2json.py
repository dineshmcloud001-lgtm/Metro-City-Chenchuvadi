import zipfile,sys,json,re,xml.etree.ElementTree as ET
sys.stdout.reconfigure(encoding='utf-8')
z=zipfile.ZipFile(sys.argv[1]);M='http://schemas.openxmlformats.org/spreadsheetml/2006/main';ns={'m':M}
ss=[''.join(t.text or '' for t in si.iter('{%s}t'%M)) for si in ET.fromstring(z.read('xl/sharedStrings.xml')).findall('m:si',ns)] if 'xl/sharedStrings.xml' in z.namelist() else []
x=ET.fromstring(z.read('xl/worksheets/sheet1.xml'))
out=[]
for row in x.iter('{%s}row'%M):
    d={}
    for c in row.iter('{%s}c'%M):
        col=re.match(r'[A-Z]+',c.get('r')).group(0)
        v=c.find('m:v',ns);t=c.get('t');val=None
        if t=='s' and v is not None: val=ss[int(v.text)]
        elif t=='inlineStr': val=''.join(e.text or '' for e in c.iter('{%s}t'%M))
        elif v is not None: val=v.text
        if val is not None and str(val).strip()!='': d[col]=str(val).strip()
    if d: out.append(d)
json.dump(out,open(sys.argv[2],'w',encoding='utf-8'),ensure_ascii=False,indent=0)
print(len(out)); print(out[0]); 
for r in out[1:]:
    if len(r)<8: print('INCOMPLETE',r)
