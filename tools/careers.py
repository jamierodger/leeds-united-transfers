#!/usr/bin/env python3
"""Builds public/careers.json for Guess the player. Each line is typed from the player's Wikipedia page (CC BY-SA) and checked against its total.
Line: name | born | position | country | senior caps | total league games on the page, or - if it gives none | years,club,games[,loan]; ...   (? = no figure given)
Add new players at the end, so the daily order already played does not move. Then run: python3 tools/careers.py (Leeds) or python3 tools/careers.py boro"""
import json, re, sys, pathlib
ROOT = pathlib.Path(__file__).resolve().parent.parent
RAW = """
James Milner|1986|Midfielder|England|61|664|2002–2004,Leeds United,48;2003,Swindon Town,6,l;2004–2008,Newcastle United,94;2005–2006,Aston Villa,27,l;2008–2010,Aston Villa,73;2010–2015,Manchester City,147;2015–2023,Liverpool,230;2023–2026,Brighton & Hove Albion,39
Tony Dorigo|1965|Defender|England|15|535|1984–1987,Aston Villa,111;1987–1991,Chelsea,146;1991–1997,Leeds United,171;1997–1998,Torino,30;1998–2000,Derby County,41;2000–2001,Stoke City,36
Max Gradel|1987|Winger|Ivory Coast|110|-|2006–2010,Leicester City,27;2007–2008,AFC Bournemouth,34,l;2009–2010,Leeds United,14,l;2010–2011,Leeds United,63;2011–2015,Saint-Étienne,101;2015–2018,AFC Bournemouth,25;2017–2018,Toulouse,29,l;2018–2020,Toulouse,57;2020–2023,Sivasspor,100;2023–2024,Gaziantep,29;2024,Sakaryaspor,2;2024–2025,Amedspor,16
Mark Viduka|1975|Forward|Australia|43|491?|1993–1995,Melbourne Knights,48;1995–1998,Dinamo Zagreb,84;1998–2000,Celtic,37;2000–2004,Leeds United,130;2004–2007,Middlesbrough,72;2007–2009,Newcastle United,38
Robert Snodgrass|1987|Winger|Scotland|28|531|2004–2008,Livingston,79;2007,Stirling Albion,12,l;2008–2012,Leeds United,168;2012–2014,Norwich City,67;2014–2017,Hull City,45;2017–2021,West Ham United,75;2017–2018,Aston Villa,40,l;2021–2022,West Bromwich Albion,14;2022,Luton Town,8;2022–2023,Heart of Midlothian,23
Rio Ferdinand|1978|Defender|England|81|514|1995–2000,West Ham United,127;1996–1997,AFC Bournemouth,10,l;2000–2002,Leeds United,54;2002–2014,Manchester United,312;2014–2015,Queens Park Rangers,11
Eirik Bakke|1977|Midfielder|Norway|27|386?|1993–1999,Sogndal,99;1999–2006,Leeds United,143;2005–2006,Aston Villa,14,l;2006–2010,Brann,82;2011–2012,Sogndal,38
Gary McAllister|1964|Midfielder|Scotland|57|720|1981–1985,Motherwell,59;1985–1990,Leicester City,201;1990–1996,Leeds United,231;1996–2000,Coventry City,119;2000–2002,Liverpool,55;2002–2004,Coventry City,55
Luke Ayling|1991|Defender|England|0|-|2009–2010,Arsenal,0;2010,Yeovil Town,4,l;2010–2014,Yeovil Town,162;2014–2016,Bristol City,80;2016–2024,Leeds United,251;2024,Middlesbrough,19,l;2024–,Middlesbrough,82
Eric Cantona|1966|Forward|France|45|368|1983–1988,Auxerre,82;1985–1986,Martigues,15,l;1988–1991,Marseille,40;1989,Bordeaux,11,l;1989–1990,Montpellier,33,l;1991–1992,Nîmes,16;1992,Leeds United,11,l;1992,Leeds United,17;1992–1997,Manchester United,143
Brian Deane|1968|Striker|England|3|652|1985–1988,Doncaster Rovers,66;1988–1993,Sheffield United,197;1993–1997,Leeds United,138;1997–1998,Sheffield United,24;1998,Benfica,18;1998–2001,Middlesbrough,87;2001–2003,Leicester City,52;2003–2004,West Ham United,26;2004–2005,Leeds United,31;2005,Sunderland,4;2005,Perth Glory,7;2005–2006,Sheffield United,2
Harry Kewell|1978|Winger|Australia|58|381|1996–2003,Leeds United,181;2003–2008,Liverpool,93;2008–2011,Galatasaray,63;2011–2012,Melbourne Victory,25;2013,Al-Gharafa,3;2013–2014,Melbourne Heart,16
Jermaine Beckford|1983|Striker|Jamaica|6|449|2003–2006,Wealdstone,82;2003–2004,Uxbridge,8,l;2006–2010,Leeds United,126;2006,Carlisle United,4,l;2007,Scunthorpe United,18,l;2010–2011,Everton,34;2011–2013,Leicester City,43;2012–2013,Huddersfield Town,21,l;2013–2015,Bolton Wanderers,46;2014–2015,Preston North End,23,l;2015–2017,Preston North End,28;2017–2019,Bury,16
Gary Speed|1969|Midfielder|Wales|85|677|1988–1996,Leeds United,248;1996–1998,Everton,58;1998–2004,Newcastle United,213;2004–2008,Bolton Wanderers,121;2008–2010,Sheffield United,37
Pontus Jansson|1991|Defender|Sweden|27|-|2009–2014,Malmö FF,98;2009,IFK Malmö,8,l;2014–2017,Torino,16;2016–2017,Leeds United,34,l;2017–2019,Leeds United,81;2019–2023,Brentford,107;2023–,Malmö FF,61
Raphinha|1996|Winger|Brazil|44|-|2016,Vitória Guimarães B,16;2016–2018,Vitória Guimarães,65;2018–2019,Sporting CP,28;2019–2020,Rennes,28;2020–2022,Leeds United,65;2022–,Barcelona,139
Lee Chapman|1959|Striker|England|0|575?|1978–1982,Stoke City,99;1978,Plymouth Argyle,4,l;1982–1983,Arsenal,23;1983–1984,Sunderland,15;1984–1988,Sheffield Wednesday,149;1988,Chamois Niortais,10;1988–1990,Nottingham Forest,48;1990–1993,Leeds United,137;1993,Portsmouth,5;1993–1995,West Ham United,40;1995,Southend United,1,l;1995–1996,Ipswich Town,22;1996,Leeds United,2,l;1996,Swansea City,7;1996,Strømsgodset,5
Kasper Schmeichel|1986|Goalkeeper|Denmark|120|698|2006–2009,Manchester City,8;2006,Darlington,4,l;2006,Bury,29,l;2007,Falkirk,15,l;2007–2008,Cardiff City,14,l;2008,Coventry City,9,l;2009–2010,Notts County,43;2010–2011,Leeds United,37;2011–2022,Leicester City,414;2022–2023,Nice,36;2023–2024,Anderlecht,31;2024–2026,Celtic,58
Danny Mills|1977|Defender|England|19|321|1994–1998,Norwich City,66;1998–1999,Charlton Athletic,45;1999–2004,Leeds United,101;2003–2004,Middlesbrough,28,l;2004–2009,Manchester City,51;2006,Hull City,9,l;2007,Charlton Athletic,19,l;2008,Derby County,2,l
Luciano Becchio|1983|Striker|Argentina|0|361|2003–2005,Mallorca B,29;2004–2005,Ciudad de Murcia,16,l;2005–2006,Terrassa,24;2006–2007,Barcelona B,10;2007–2008,Mérida,50;2008–2013,Leeds United,190;2013–2015,Norwich City,13;2014–2015,Rotherham United,5,l;2015,Belgrano,3;2016,Rotherham United,2;2017,Atlético Baleares,18;2017,Binissalem,1
John Charles|1931|Forward|Wales|38|715|1949–1957,Leeds United,297;1957–1962,Juventus,155;1962,Leeds United,11;1962–1963,Roma,10;1963–1966,Cardiff City,69;1966–1971,Hereford United,173;1972–1974,Merthyr Tydfil,?
Fabian Delph|1989|Midfielder|England|20|253|2006–2009,Leeds United,44;2009–2015,Aston Villa,112;2012,Leeds United,5,l;2015–2019,Manchester City,57;2019–2022,Everton,35
Rod Wallace|1969|Striker|England|0|473|1987–1991,Southampton,128;1991–1998,Leeds United,212;1998–2001,Rangers,77;2001–2002,Bolton Wanderers,19;2002–2004,Gillingham,37
Robbie Keane|1980|Striker|Republic of Ireland|146|578|1997–1999,Wolverhampton Wanderers,73;1999–2000,Coventry City,31;2000–2001,Inter Milan,6;2000–2001,Leeds United,18,l;2001–2002,Leeds United,28;2002–2008,Tottenham Hotspur,197;2008–2009,Liverpool,19;2009–2011,Tottenham Hotspur,41;2010,Celtic,16,l;2011,West Ham United,9,l;2011–2016,LA Galaxy,125;2012,Aston Villa,6,l;2017–2018,ATK,9
Michael Bridges|1978|Forward|England|0|344|1995–1999,Sunderland,79;1999–2004,Leeds United,56;2004,Newcastle United,6,l;2004,Bolton Wanderers,0;2004,Sunderland,11,l;2004–2005,Sunderland,8;2005,Bristol City,11;2005,Carlisle United,7,l;2006,Carlisle United,23;2006–2009,Hull City,22;2007–2008,Sydney FC,9,l;2008–2009,Carlisle United,30,l;2009,Milton Keynes Dons,1;2009–2014,Newcastle Jets,63;2015,Lambton Jaffas,18
Billy Bremner|1942|Midfielder|Scotland|54|653|1960–1976,Leeds United,587;1976–1978,Hull City,61;1980–1982,Doncaster Rovers,5
Ross McCormack|1986|Striker|Scotland|13|-|2004–2006,Rangers,11;2006,Doncaster Rovers,17,l;2006–2008,Motherwell,48;2008–2010,Cardiff City,74;2010–2014,Leeds United,144;2014–2016,Fulham,89;2016–2019,Aston Villa,20;2017,Nottingham Forest,6,l;2017–2018,Melbourne City,17,l;2018–2019,Central Coast Mariners,3,l;2019,Motherwell,3,l;2020–2021,Aldershot Town,2;2023–2024,Liversedge,2;2024,Doncaster City,1;2026,Giffnock North,6;2026–,Knaresborough Town,8
Jimmy Floyd Hasselbaink|1972|Striker|Netherlands|23|457|1990–1991,Telstar,4;1991–1994,AZ,35;1994–1995,Neerlandia,?;1995–1996,Campomaiorense,31;1996–1997,Boavista,29;1997–1999,Leeds United,69;1999–2000,Atlético Madrid,34;2000–2004,Chelsea,136;2004–2006,Middlesbrough,58;2006–2007,Charlton Athletic,25;2007–2008,Cardiff City,36
Vinnie Jones|1965|Midfielder|Wales|9|446|1984–1986,Wealdstone,38;1986,IFK Holmsund,22,l;1986–1989,Wimbledon,77;1989–1990,Leeds United,46;1990–1991,Sheffield United,35;1991–1992,Chelsea,42;1992–1998,Wimbledon,177;1998–1999,Queens Park Rangers,9
Crysencio Summerville|2001|Winger|Netherlands|12|-|2018–2020,Feyenoord,0;2018–2019,FC Dordrecht,18,l;2019–2020,ADO Den Haag,21,l;2020–2024,Leeds United,77;2024–2026,West Ham United,50;2026–,Al Hilal,14
Olivier Dacourt|1974|Midfielder|France|21|385|1992–1998,Strasbourg,127;1998–1999,Everton,30;1999–2000,Lens,26;2000–2003,Leeds United,57;2003,Roma,18,l;2003–2006,Roma,76;2006–2009,Inter Milan,34;2009,Fulham,9,l;2009–2010,Standard Liège,8
Peter Lorimer|1946|Midfielder|Scotland|21|691|1962–1979,Leeds United,450;1971,Cape Town City,6,l;1979,Toronto Blizzard,29;1979–1980,York City,29;1980,Toronto Blizzard,18;1981–1983,Vancouver Whitecaps,80;1983,UCD,3,l;1983–1985,Leeds United,76;1985–1986,Whitby Town,?;1986,Hapoel Haifa,?
Aaron Lennon|1987|Winger|England|21|479|2003–2005,Leeds United,38;2005–2015,Tottenham Hotspur,266;2015,Everton,14,l;2015–2018,Everton,51;2018–2020,Burnley,46;2020–2021,Kayserispor,36;2021–2022,Burnley,28
Mateusz Klich|1990|Midfielder|Poland|41|-|2008–2011,Cracovia,56;2011–2013,VfL Wolfsburg II,12;2012–2013,PEC Zwolle,13,l;2013–2014,PEC Zwolle,30;2014–2015,VfL Wolfsburg II,6;2015–2016,Kaiserslautern,21;2015–2016,Kaiserslautern II,4;2016–2017,Twente,29;2017–2023,Leeds United,177;2018,Utrecht,16,l;2023–2024,D.C. United,63;2025,Atlanta United,16;2025–,Cracovia,27
Ian Rush|1961|Forward|Wales|73|601|1978–1980,Chester,34;1980–1986,Liverpool,182;1986–1988,Juventus,29;1986–1987,Liverpool,42,l;1988–1996,Liverpool,245;1996–1997,Leeds United,36;1997–1998,Newcastle United,10;1998,Sheffield United,4,l;1998–1999,Wrexham,17;1999–2000,Sydney Olympic,2
Paul Reaney|1944|Defender|England|3|649?|1962–1978,Leeds United,556;1978–1980,Bradford City,38;1980–1981,Newcastle KB United,53
Nigel Martyn|1966|Goalkeeper|England|23|666|1986–1987,St Blazey,?;1987–1989,Bristol Rovers,101;1989–1996,Crystal Palace,272;1996–2003,Leeds United,207;2003–2006,Everton,86
Ian Harte|1977|Defender|Republic of Ireland|64|459|1996–2004,Leeds United,213;2004–2007,Levante,66;2007–2008,Sunderland,8;2008–2009,Blackpool,4;2009–2010,Carlisle United,52;2010–2013,Reading,88;2013–2015,AFC Bournemouth,28
Kalvin Phillips|1995|Midfielder|England|31|-|2014–2022,Leeds United,214;2022–,Manchester City,16;2024,West Ham United,8,l;2024–2025,Ipswich Town,19,l;2026,Sheffield United,3,l;2026–,Sheffield United,16,l
Tony Yeboah|1966|Striker|Ghana|59|386|1981–1983,Asante Kotoko,?;1983–1985,Cornerstone,?;1986–1987,Okwawu United,35;1988–1990,Saarbrücken,65;1990–1995,Eintracht Frankfurt,123;1995–1997,Leeds United,47;1997–2001,Hamburger SV,100;2001–2002,Al-Ittihad,16
Jonathan Woodgate|1980|Defender|England|8|310|1998–2003,Leeds United,104;2003–2004,Newcastle United,28;2004–2007,Real Madrid,9;2006–2007,Middlesbrough,30,l;2007–2008,Middlesbrough,16;2008–2011,Tottenham Hotspur,49;2011–2012,Stoke City,17;2012–2016,Middlesbrough,57
Joe Jordan|1951|Forward|Scotland|52|456?|1968–1970,Morton,6;1970–1977,Leeds United,170;1978–1981,Manchester United,109;1981–1983,AC Milan,52;1983–1984,Hellas Verona,12;1984–1987,Southampton,48;1987–1988,Bristol City,57
Patrick Bamford|1993|Forward|England|1|-|2011–2012,Nottingham Forest,2;2012–2017,Chelsea,0;2012–2013,Milton Keynes Dons,14,l;2013–2014,Milton Keynes Dons,23,l;2014,Derby County,21,l;2014–2015,Middlesbrough,38,l;2015,Crystal Palace,6,l;2016,Norwich City,7,l;2016–2017,Burnley,6,l;2017–2018,Middlesbrough,47;2018–2025,Leeds United,192;2025–,Sheffield United,28
Gordon Strachan|1957|Midfielder|Scotland|50|635|1974–1977,Dundee,69;1977–1984,Aberdeen,183;1984–1989,Manchester United,160;1989–1995,Leeds United,197;1995–1997,Coventry City,26
David Batty|1968|Midfielder|England|42|438|1987–1993,Leeds United,211;1993–1996,Blackburn Rovers,54;1996–1998,Newcastle United,83;1998–2004,Leeds United,90
Robbie Fowler|1975|Striker|England|26|459|1993–2001,Liverpool,236;2001–2003,Leeds United,30;2003–2006,Manchester City,80;2006–2007,Liverpool,30;2007–2008,Cardiff City,13;2008,Blackburn Rovers,3;2009–2010,North Queensland Fury,26;2010–2011,Perth Glory,28;2011–2012,Muangthong United,13
"""
# Boro. "@Name" takes that player's line from the Leeds list above. The other names offered come from public/boro/games.json.
BORO = """
Gareth Southgate|1970|Defender|England|57|503|1988–1995,Crystal Palace,152;1995–2001,Aston Villa,191;2001–2006,Middlesbrough,160
Fabrizio Ravanelli|1968|Striker|Italy|22|521|1986–1989,Perugia,90;1989,Avellino,7;1989–1990,Casertana,27;1990–1992,Reggiana,66;1992–1996,Juventus,111;1996–1997,Middlesbrough,35;1997–1999,Marseille,64;1999–2001,Lazio,27;2001–2003,Derby County,50;2003–2004,Dundee,5;2004–2005,Perugia,39
Stewart Downing|1984|Winger|England|35|597|2001–2009,Middlesbrough,181;2003,Sunderland,7,l;2009–2011,Aston Villa,63;2011–2013,Liverpool,65;2013–2015,West Ham United,69;2015–2019,Middlesbrough,153;2019–2021,Blackburn Rovers,59
Graeme Souness|1953|Midfielder|Scotland|54|545?|1970–1972,Tottenham Hotspur,0;1972,Montreal Olympique,10,l;1972–1978,Middlesbrough,201;1977,West Adelaide Hellas,6,l;1978–1984,Liverpool,247;1984–1986,Sampdoria,56;1986–1991,Rangers,50
Britt Assombalonga|1992|Forward|DR Congo|10|-|2011–2013,Watford,4;2011–2012,Wealdstone,11,l;2012,Braintree Town,5,l;2012–2013,Southend United,43,l;2013–2014,Peterborough United,43;2014–2017,Nottingham Forest,65;2017–2021,Middlesbrough,152;2021–2023,Adana Demirspor,49;2023,Watford,11;2023–2024,Antalyaspor,22;2024–2025,Amedspor,18;2025–2026,Barnet,16;2026–,Harborough Town,18
Juninho|1973|Attacking midfielder|Brazil|49|359|1993–1995,São Paulo,44;1995–1997,Middlesbrough,57;1997–2002,Atlético Madrid,55;1999–2000,Middlesbrough,28,l;2000–2001,Vasco da Gama,47,l;2002,Flamengo,0,l;2002–2004,Middlesbrough,35;2004–2005,Celtic,14;2005–2006,Palmeiras,63;2007,Flamengo,0;2007–2008,Sydney FC,14;2010,Ituano,2
Bernie Slaven|1960|Forward|Republic of Ireland|7|467?|1981–1983,Greenock Morton,21;1983,Airdrieonians,2;1983,Queen of the South,2;1983–1985,Albion Rovers,42;1985–1993,Middlesbrough,307;1993–1994,Port Vale,33;1994–1995,Darlington,37;1997–1999,Billingham Synthonia,21
Mark Schwarzer|1972|Goalkeeper|Australia|109|625|1990–1994,Marconi Stallions,58;1994–1995,Dynamo Dresden,2;1995–1996,Kaiserslautern,4;1996–1997,Bradford City,13;1997–2008,Middlesbrough,366;2008–2013,Fulham,172;2013–2015,Chelsea,4;2015–2016,Leicester City,6
Albert Adomah|1987|Winger|Ghana|19|-|2006–2008,Harrow Borough,69;2008–2010,Barnet,112;2010–2013,Bristol City,131;2013–2016,Middlesbrough,130;2016–2019,Aston Villa,113;2019–2020,Nottingham Forest,24;2020,Cardiff City,9,l;2020–2024,Queens Park Rangers,121;2024–,Walsall,95
@Mark Viduka
Gary Pallister|1965|Defender|England|22|535|1982–1984,Billingham Town,?;1985–1989,Middlesbrough,156;1985,Darlington,7,l;1989–1998,Manchester United,317;1998–2001,Middlesbrough,55
Massimo Maccarone|1979|Striker|Italy|2|682|1998–2000,AC Milan,0;1998,Modena,0,l;1998–1999,Prato,21,l;1999,Varese,3,l;1999–2000,Prato,28;2000–2002,Empoli,68;2002–2007,Middlesbrough,80;2004–2005,Parma,7,l;2005,Siena,17,l;2007–2010,Siena,113;2010–2011,Palermo,18;2011–2014,Sampdoria,38;2012–2014,Empoli,105,l;2014–2017,Empoli,99;2017–2018,Brisbane Roar,28;2018–2020,Carrarese,57
Brian Clough|1935|Striker|England|2|274|1955–1961,Middlesbrough,213;1961–1964,Sunderland,61
@Patrick Bamford
Gaizka Mendieta|1974|Midfielder|Spain|40|395|1992,Castellón,16;1992–1994,Valencia B,34;1993–2001,Valencia,230;2001–2004,Lazio,20;2002–2003,Barcelona,33,l;2003–2004,Middlesbrough,31,l;2004–2008,Middlesbrough,31
Tony Mowbray|1963|Defender|England|0|553|1982–1991,Middlesbrough,348;1991–1995,Celtic,77;1995–2000,Ipswich Town,128
Paul Merson|1968|Forward|England|21|626|1985–1997,Arsenal,327;1987,Brentford,7,l;1997–1998,Middlesbrough,48;1998–2002,Aston Villa,117;2002–2003,Portsmouth,45;2003–2006,Walsall,77;2006,Tamworth,1;2012,Welshpool Town,1;2017–2018,Caerau,1;2019–2020,Hanworth Villa,2
@Jonathan Woodgate
Craig Hignett|1970|Midfielder|England|0|463?|1988–1992,Crewe Alexandra,121;1992,Stafford Rangers,14,l;1992–1998,Middlesbrough,155;1998,Aberdeen,13;1998–2000,Barnsley,66;2000–2003,Blackburn Rovers,53;2002,Coventry City,8,l;2003–2004,Leicester City,13;2004,Crewe Alexandra,15,l;2004,Leeds United,0;2004–2005,Darlington,19;2005–2006,Apollon Limassol,11;2006–2007,Spennymoor United,0;2007,Hartlepool United,2;2008–2009,Billingham Synthonia,2
Yakubu|1982|Striker|Nigeria|58|424?|1998–1999,Julius Berger,?;1999–2003,Maccabi Haifa,49;1999–2000,Hapoel Kfar Saba,23,l;2003,Portsmouth,14,l;2003–2005,Portsmouth,67;2005–2007,Middlesbrough,73;2007–2011,Everton,82;2011,Leicester City,20,l;2011–2012,Blackburn Rovers,30;2012–2013,Guangzhou R&F,43;2014–2015,Al-Rayyan,10;2015,Reading,7;2015–2016,Kayserispor,12;2017,Coventry City,3
@Brian Deane
Paul Ince|1967|Midfielder|England|53|609|1986–1989,West Ham United,72;1989–1995,Manchester United,206;1995–1997,Inter Milan,54;1997–1999,Liverpool,65;1999–2002,Middlesbrough,93;2002–2006,Wolverhampton Wanderers,115;2006,Swindon Town,3;2007,Macclesfield Town,1
Afonso Alves|1981|Striker|Brazil|8|227?|2001–2002,Atlético Mineiro,?;2002–2003,Örgryte,39;2004–2006,Malmö FF,55;2006–2008,Heerenveen,39;2008–2009,Middlesbrough,42;2009–2010,Al Sadd,13;2010,Al-Rayyan,7,l;2010–2012,Al-Rayyan,27;2012–2013,Al-Gharafa,4
Ugo Ehiogu|1972|Defender|England|4|406|1989–1991,West Bromwich Albion,2;1991–2000,Aston Villa,237;2000–2007,Middlesbrough,126;2006–2007,Leeds United,6,l;2007–2008,Rangers,9;2008–2009,Sheffield United,26;2012,Wembley,0
@Jimmy Floyd Hasselbaink
Boudewijn Zenden|1976|Midfielder|Netherlands|54|410|1993–1998,PSV,112;1998–2001,Barcelona,64;2001–2004,Chelsea,43;2003–2004,Middlesbrough,31,l;2004–2005,Middlesbrough,36;2005–2007,Liverpool,23;2007–2009,Marseille,54;2009–2011,Sunderland,47
Álvaro Negredo|1985|Striker|Spain|21|629|2003–2005,Rayo Vallecano B,40;2004–2005,Rayo Vallecano,12;2005–2007,Real Madrid B,65;2007–2009,Almería,70;2009,Real Madrid,0;2009–2013,Sevilla,139;2013–2015,Manchester City,32;2014–2015,Valencia,30,l;2015–2017,Valencia,25;2016–2017,Middlesbrough,36,l;2017–2018,Beşiktaş,35;2018–2020,Al-Nasr,36;2020–2024,Cádiz,97;2024,Valladolid,12
@Danny Mills
George Boateng|1975|Midfielder|Netherlands|4|499|1994–1995,Excelsior,9;1995–1997,Feyenoord,68;1997–1999,Coventry City,46;1999–2002,Aston Villa,103;2002–2008,Middlesbrough,182;2008–2010,Hull City,52;2010–2011,Skoda Xanthi,19;2011–2012,Nottingham Forest,5;2012–2013,T-Team,15
Christian Ziege|1972|Defender|Germany|72|329|1990–1997,Bayern Munich,185;1997–1999,AC Milan,39;1999–2000,Middlesbrough,29;2000–2001,Liverpool,16;2001–2004,Tottenham Hotspur,47;2004–2005,Borussia Mönchengladbach,13
Nick Barmby|1974|Midfielder|England|23|490|1992–1995,Tottenham Hotspur,89;1995–1996,Middlesbrough,42;1996–2000,Everton,116;2000–2002,Liverpool,32;2002–2004,Leeds United,25;2004,Nottingham Forest,6,l;2004–2012,Hull City,180
Christian Karembeu|1970|Midfielder|France|53|395?|1990–1995,Nantes,130;1995–1997,Sampdoria,62;1997–2000,Real Madrid,51;2000–2001,Middlesbrough,33;2001–2004,Olympiacos,68;2004–2005,Servette,23;2005–2006,Bastia,7
Colin Cooper|1967|Defender|England|2|606|1984–1991,Middlesbrough,188;1991–1993,Millwall,77;1993–1998,Nottingham Forest,180;1998–2006,Middlesbrough,158;2004,Sunderland,3,l
Víctor Valdés|1982|Goalkeeper|Spain|20|509|2000,Barcelona C,16;2000–2003,Barcelona B,71;2002–2014,Barcelona,387;2015–2016,Manchester United,2;2016,Standard Liège,5,l;2016–2017,Middlesbrough,28
Lee Cattermole|1988|Midfielder|England|0|346|2005–2008,Middlesbrough,69;2008–2009,Wigan Athletic,33;2009–2019,Sunderland,233;2019–2020,VVV-Venlo,11
Alen Bokšić|1970|Forward|Croatia|40|359?|1987–1991,Hajduk Split,95;1991–1992,Cannes,1;1992–1993,Marseille,49;1993–1996,Lazio,67;1996–1997,Juventus,22;1997–2000,Lazio,48;2000–2003,Middlesbrough,68
George Friend|1987|Defender|England|0|456|2005–2008,Exeter City,37;2008–2010,Wolverhampton Wanderers,7;2009,Millwall,6,l;2009,Southend United,6,l;2009,Scunthorpe United,4,l;2010,Exeter City,13,l;2010–2012,Doncaster Rovers,59;2012–2020,Middlesbrough,266;2020–2023,Birmingham City,46;2023–2024,Bristol Rovers,12
Craig Johnston|1960|Midfielder|Australia|0|267|1977–1981,Middlesbrough,64;1978,Newcastle KB United,9,l;1981–1988,Liverpool,190;1982,Newcastle KB United,4,l
Robert Huth|1984|Defender|Germany|19|326|2002–2006,Chelsea,42;2006–2009,Middlesbrough,53;2009–2015,Stoke City,149;2015,Leicester City,14,l;2015–2019,Leicester City,68
Stuart Ripley|1967|Winger|England|2|510|1985–1992,Middlesbrough,249;1986,Bolton Wanderers,5,l;1992–1998,Blackburn Rovers,187;1998–2002,Southampton,53;2000–2001,Barnsley,10,l;2001,Sheffield Wednesday,6,l
Cristhian Stuani|1986|Striker|Uruguay|50|-|2004–2007,Danubio,36;2006–2007,Bella Vista,14,l;2008–2012,Reggina,18;2009–2010,Albacete,39,l;2010–2011,Levante,30,l;2011–2012,Racing Santander,32,l;2012–2015,Espanyol,103;2015–2017,Middlesbrough,59;2017–,Girona,279
James Morrison|1986|Midfielder|Scotland|46|375|2004–2007,Middlesbrough,66;2007–2019,West Bromwich Albion,309
Wilf Mannion|1918|Forward|England|26|-|1936–1954,Middlesbrough,341;1954–1956,Hull City,16;1956,Poole Town,?;1956–1958,Cambridge United,?;1960–1962,Earlestown,?
Marten de Roon|1991|Midfielder|Netherlands|44|-|2010–2012,Sparta Rotterdam,58;2012–2015,Heerenveen,94;2015–2016,Atalanta,36;2016–2017,Middlesbrough,34;2017–2026,Atalanta,304;2026–,Roma,4
Grant Leadbitter|1986|Midfielder|England|0|513|2003–2009,Sunderland,111;2005,Rotherham United,5,l;2009–2012,Ipswich Town,116;2012–2019,Middlesbrough,212;2019–2021,Sunderland,69
Chris Riggott|1980|Defender|England|0|206|1999–2003,Derby County,91;2003–2010,Middlesbrough,104;2008,Stoke City,9,l;2010–2011,Cardiff City,2;2011–2012,Derby County,0;2012,Burton Albion,0
"""
# Other names offered as you type, so the list does not give the answer away. All played for Leeds.
OTHERS = "Jack Charlton|Norman Hunter|Johnny Giles|Allan Clarke|Mick Jones|Eddie Gray|Paul Madeley|Terry Cooper|Gary Sprake|David Harvey|Gordon McQueen|Trevor Cherry|Tony Currie|Frank Worthington|Kenny Burns|Arthur Graham|John Sheridan|Ian Baird|John Lukic|Chris Whyte|Chris Fairclough|Mel Sterland|Steve Hodge|David Rocastle|Phil Masinga|Carlton Palmer|Tomas Brolin|Lee Sharpe|Lee Bowyer|Lucas Radebe|Gary Kelly|Alf-Inge Haaland|David Hopkin|Gunnar Halle|Alan Smith|Stephen McPhail|Michael Duberry|Darren Huckerby|Dominic Matteo|Seth Johnson|Paul Robinson|Nick Barmby|Roque Júnior|Jermaine Pennant|Scott Carson|Noel Whelan|Rob Hulse|David Healy|Robbie Blake|Shaun Derry|Neil Sullivan|Matthew Kilgallon|Jonny Howson|Bradley Johnson|Andros Townsend|Tom Lees|Sam Byram|Paddy Kenny|El Hadji Diouf|Luke Varney|Steve Morison|Lewis Cook|Alex Mowatt|Charlie Taylor|Mirco Antenucci|Souleymane Doukara|Billy Sharp|Chris Wood|Robert Green|Kyle Bartley|Liam Cooper|Stuart Dallas|Pablo Hernández|Ronaldo Vieira|Samuel Sáiz|Ezgjan Alioski|Kemar Roofe|Gaetano Berardi|Adam Forshaw|Jack Harrison|Jack Clarke|Tyler Roberts|Eddie Nketiah|Ben White|Hélder Costa|Illan Meslier|Rodrigo|Robin Koch|Diego Llorente|Pascal Struijk|Junior Firpo|Joe Gelhardt|Tyler Adams|Marc Roca|Luis Sinisterra|Rasmus Kristensen|Weston McKennie|Georginio Rutter|Charlie Cresswell|Archie Gray|Glen Kamara|Jaidon Anthony|Djed Spence|Manor Solomon".split('|')
BOROS = sys.argv[1:] == ['boro']; US = 'Middlesbrough' if BOROS else 'Leeds United'
if BOROS:
    line = {l.split('|')[0]: l for l in RAW.strip().splitlines()}; RAW = '\n'.join(line[l[1:]] if l[0] == '@' else l for l in BORO.strip().splitlines())
    names = {l.split('|')[0] for l in RAW.splitlines()}; OTHERS = [p[0] for p in json.loads((ROOT / 'public/boro/games.json').read_text())['players'] if p[0] not in names]
# Difficulty: the more prestigious the whole career, the easier. Out of 100: senior caps (45, full marks from 45 caps), league games for the biggest clubs (35), league games for the club itself (20).
BIG = {'Manchester United','Manchester City','Liverpool','Chelsea','Arsenal','Tottenham Hotspur','Newcastle United','Everton','Aston Villa','Celtic','Rangers','Real Madrid','Barcelona','Atlético Madrid','Juventus','Inter Milan','AC Milan','Roma','Marseille','Galatasaray','Benfica','Sporting CP','Leicester City'}
def prestige(p):
    big = sum(t[2] or 0 for t in p['t'] if t[1] in BIG); leeds = sum(t[2] or 0 for t in p['t'] if t[1] == US)
    c, b, u = (30, 20, 50) if BOROS else (45, 35, 20)  # Boro fans know the club's own players best, so games for Boro count for most.
    return round(c * min(p["caps"], 45) / 45 + b * min(big, 250) / 250 + u * min(leeds, 250) / 250)
out = []
for line in RAW.strip().splitlines():
    n, b, pos, nat, caps, total, path = line.split('|'); t = []
    for x in path.split(';'):
        y, c, a, *l = x.split(','); assert re.fullmatch(r'\d{4}(–(\d{4})?)?', y), (n, y)
        t.append([y, c, None if a == '?' else int(a)] + ([1] if l else []))
    s = sum(x[2] or 0 for x in t)
    if total.isdigit() and int(total) != s: sys.exit(f'{n}: games add up to {s}, the page says {total}')
    if total.endswith('?'): print(f'{n}: adds up to {s}, the page says {total[:-1]}')
    assert any(x[1] == US and x[2] for x in t), n + ' has no league game for ' + US
    p = {'n': n, 'pos': pos, 'nat': nat, 'caps': int(caps), 't': t}; p['pr'] = prestige(p); out.append(p)
rank = sorted(out, key=lambda p: -p['pr'])
for i, p in enumerate(rank): p['d'] = 1 + i * 4 // len(rank)
for p in rank: print(p['pr'], p['d'], p['n'])
for p in out: del p['pr']
assert len({p['n'] for p in out}) == len(out) and not {p['n'] for p in out} & set(OTHERS)
DAY = '2027-01-01' if BOROS else '2026-12-31'
(ROOT / ('public/boro/careers.json' if BOROS else 'public/careers.json')).write_text('{\n "note": "Made by tools/careers.py. Career records from Wikipedia, CC BY-SA. League games only.",\n "checked": "' + DAY + '",\n "start": "' + DAY + '",\n "others": ' + json.dumps(OTHERS, ensure_ascii=False) + ',\n "players": [\n' + ',\n'.join('  ' + json.dumps(p, ensure_ascii=False, separators=(',', ':')) for p in out) + '\n ]\n}\n', encoding='utf-8')
