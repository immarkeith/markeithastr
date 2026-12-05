import json,re,datetime,sys
W="/tmp/w/"
M=["January","February","March","April","May","June","July","August","September","October","November","December"]
def fmts(d):
    y,m,dd=map(int,d.split("-")); return [f"{M[m-1]} {dd}, {y}", f"on {M[m-1]} {dd} ", f"{M[m-1]} {dd}<", f"day, {M[m-1]} {dd}", f"{dd} {M[m-1]} {y}", d, f"{y}|{m}|{dd}", f"{y}|{m:02d}|{dd:02d}"]
src={ # key: (page, league, sport)
 "sb-lvi":("Super_Bowl_LVI","NFL","American Football"),"sb-lix":("Super_Bowl_LIX","NFL","American Football"),
 "nfl-kickoff":("NFL_Kickoff_Game","NFL","American Football"),"nfl-draft":("NFL_draft","NFL","American Football"),
 "nba-finals":("NBA_Finals","NBA","Basketball"),"mlb-ws":("World_Series","MLB","Baseball"),
 "mlb-opening":("Opening_Day","MLB","Baseball"),
 "ncaa-m":("NCAA_Division_I_men%27s_basketball_tournament","NCAA","Basketball"),
 "ncaa-w":("NCAA_Division_I_women%27s_basketball_tournament","NCAA","Basketball"),
 "cfp":("College_Football_Playoff_National_Championship","NCAA","American Football"),
 "nhl-scf":("Stanley_Cup_Final","NHL","Ice Hockey"),"wwe-wm":("WrestleMania","WWE","Professional Wrestling"),
 "derby":("Kentucky_Derby","Horse Racing","Horse Racing"),
 "oly-2020":("2020_Summer_Olympics","Olympics","Multi-sport"),"oly-2022":("2022_Winter_Olympics","Olympics","Multi-sport"),
 "oly-2024":("2024_Summer_Olympics","Olympics","Multi-sport"),"oly-2026":("2026_Winter_Olympics","Olympics","Multi-sport")}
ev=[("sb-lvi","Super Bowl LVI","2022-02-13","championship"),("sb-lix","Super Bowl LIX","2025-02-09","championship")]
ev+=[("nfl-kickoff",f"NFL Kickoff Game {d[:4]}",d,"season_opener") for d in ["2021-09-09","2022-09-08","2023-09-07","2024-09-05","2025-09-04"]]
ev+=[("nfl-draft",f"NFL Draft {d[:4]} first round",d,"draft") for d in ["2021-04-29","2022-04-28","2023-04-27","2024-04-25","2025-04-24"]]
ev+=[("nba-finals",f"NBA Finals {d[:4]} Game 1",d,"championship") for d in ["2021-07-06","2022-06-02","2023-06-01","2024-06-06","2025-06-05"]]
ev+=[("mlb-ws",f"World Series {d[:4]} Game 1",d,"championship") for d in ["2021-10-26","2022-10-28","2023-10-27","2024-10-25","2025-10-24"]]
ev+=[("mlb-opening",f"MLB Opening Day {d[:4]}",d,"season_opener") for d in ["2021-04-01","2022-04-07","2023-03-30","2024-03-28","2025-03-27"]]
ev+=[("ncaa-m",f"NCAA Men's Basketball Championship {d[:4]}",d,"championship") for d in ["2021-04-05","2022-04-04","2023-04-03","2024-04-08","2025-04-07"]]
ev+=[("ncaa-w",f"NCAA Women's Basketball Championship {d[:4]}",d,"championship") for d in ["2021-04-04","2022-04-03","2023-04-02","2024-04-07","2025-04-06"]]
ev+=[("cfp",f"CFP National Championship {d[:4]}",d,"championship") for d in ["2021-01-11","2022-01-10","2023-01-09","2024-01-08","2025-01-20"]]
ev+=[("nhl-scf",f"Stanley Cup Final {d[:4]} Game 1",d,"championship") for d in ["2021-06-28","2022-06-15","2023-06-03","2024-06-08","2025-06-04"]]
ev+=[("wwe-wm",f"WrestleMania {n} Night 1",d,"showcase") for n,d in [("37","2021-04-10"),("38","2022-04-02"),("39","2023-04-01"),("40","2024-04-06"),("41","2025-04-19")]]
ev+=[("derby",f"Kentucky Derby {d[:4]}",d,"showcase") for d in ["2021-05-01","2022-05-07","2023-05-06","2024-05-04","2025-05-03"]]
ev+=[("oly-2020","Tokyo 2020 Summer Olympics opening","2021-07-23","opening"),("oly-2022","Beijing 2022 Winter Olympics opening","2022-02-04","opening"),("oly-2024","Paris 2024 Summer Olympics opening","2024-07-26","opening"),("oly-2026","Milan Cortina 2026 Winter Olympics opening","2026-02-06","opening")]
sources=[];facts=[];bad=[];used=set()
PER={'nba-finals':'{y}_NBA_Finals','mlb-ws':'{y}_World_Series','nhl-scf':'{y}_Stanley_Cup_Final','nfl-draft':'{y}_NFL_draft','nfl-kickoff':'{y}_NFL_season','mlb-opening':'{y}_Major_League_Baseball_season','ncaa-m':'{y}_NCAA_Division_I_men%27s_basketball_tournament','ncaa-w':'{y}_NCAA_Division_I_women%27s_basketball_tournament','derby':'{y}_Kentucky_Derby'}
WM={'37':'WrestleMania_37','38':'WrestleMania_38','39':'WrestleMania_39','40':'WrestleMania_XL','41':'WrestleMania_41'}
pages={}
for k,name,d,stage in ev:
    page,lg,sp=src[k]
    if k in PER: page=PER[k].format(y=d[:4])
    if k=='wwe-wm': page=WM[name.split()[1]]
    sk=re.sub(r'[^a-z0-9]+','-',page.lower().replace('%27','')).strip('-'); pages[sk]=page; t=open(W+page+".txt",encoding="utf8").read()
    hit=next((f for f in fmts(d) if f in t),None)
    if not hit: bad.append((name,d)); continue
    used.add(sk)
    slug=re.sub(r"[^a-z0-9]+","-",name.lower()).strip("-")
    facts.append({"category":"events","record_key":f"sports-history:v2:event:{slug}","payload":{"source_key":f"sports-history:v2:source:{sk}","available_at":None,"name":name,"league":lg,"sport":sp,"occurred_date":d,"occurred_at":None,"event_timezone":"America/New_York","date_precision":"day","event_type":"milestone","stage":stage,"source_published_at":None,"announced_at":None,"availability_status":"needs_historical_publication_evidence","coverage":"curated_marquee_milestone_not_complete_season","verification":f"date string '{hit}' present in source text"}})
for k in sorted(used):
    page=pages[k]
    sources.append({"key":f"sports-history:v2:source:{k}","url":f"https://en.wikipedia.org/wiki/{page}","excerpt":f"Secondary reference article ({page.replace('_',' ').replace('%27',chr(39))}) retrieved 2026-12-05; each linked event date was matched in its text. Pending official league confirmation.","published_at":None,"retrieval":"search_excerpt"})
json.dump({"schema_version":1,"key":"sports-history:marquee-calendar:v2","sources":sources,"facts":facts},open("/dev-server/data/sports/history-calendar-v2.json","w"),indent=2)
print(len(sources),len(facts),"UNVERIFIED:",bad)
