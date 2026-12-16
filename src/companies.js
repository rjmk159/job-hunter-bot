import fs from 'node:fs';
import path from 'node:path';
import { CONFIG_DIR } from './config.js';

// Company registry. One line per company:  Name | system | id
//   system: greenhouse | greenhouse-eu | lever | ashby | workable | smartrecruiters | workday | rippling | keka | trakstar | recruitee | auto | manual
//   auto   = the bot finds the company's job board by itself (tries Greenhouse, Lever, Ashby, Workable, Rippling, Keka, Trakstar, Recruitee)
//   manual = custom career site the bot cannot read; it lists the link in every report so you can check it
// Board ids marked "verified" were seen live on 10-11 Dec 2026.
// Atlassian (removed at your request) and BrowserStack (your employer) are intentionally left out.

const RAW = `
# ---------- 1-100: original list ----------
Google | manual | https://www.google.com/about/careers/applications/jobs/results?location=India&q=frontend
Microsoft | manual | https://apply.careers.microsoft.com/careers?query=frontend&location=India
Amazon | manual | https://www.amazon.jobs/en/search?base_query=frontend&loc_query=India
Meta | manual | https://www.metacareers.com/jobs
Apple | apple | india-INDC
Adobe | workday | adobe.wd5.myworkdayjobs.com|adobe|external_experienced
Salesforce | workday | salesforce.wd12.myworkdayjobs.com|salesforce|External_Career_Site
Intuit | manual | https://careers.intuit.com/
ServiceNow | manual | https://careers.servicenow.com/jobs/?search=&country=India
Oracle | manual | https://careers.oracle.com/
SAP | manual | https://jobs.sap.com/
Cisco | manual | https://careers.cisco.com/
NVIDIA | workday | nvidia.wd5.myworkdayjobs.com|nvidia|NVIDIAExternalCareerSite
AMD | manual | https://careers.amd.com/
Qualcomm | manual | https://careers.qualcomm.com/
Intel | workday | intel.wd1.myworkdayjobs.com|intel|External
Uber | manual | https://jobs.uber.com/en/jobs/?keyword=frontend
LinkedIn | manual | https://careers.linkedin.com/
PayPal | workday | paypal.wd1.myworkdayjobs.com|paypal|jobs
Visa | manual | https://corporate.visa.com/en/jobs/?cities=Bangalore
Mastercard | workday | mastercard.wd1.myworkdayjobs.com|mastercard|CorporateCareers
Expedia Group | manual | https://careers.expediagroup.com/jobs/?keyword=frontend&filter%5Bcountry%5D%5B0%5D=India
Booking Holdings (Agoda) | greenhouse | agoda
Walmart Global Tech | manual | https://careers.walmart.com/
GitLab | greenhouse | gitlab
GitHub | manual | https://www.github.careers/
Cloudflare | greenhouse | cloudflare
Datadog | greenhouse | datadog
Elastic | greenhouse | elastic
MongoDB | greenhouse | mongodb
Confluent | manual | https://careers.confluent.io/open-positions/india
HashiCorp | manual | https://www.hashicorp.com/careers
Grafana Labs | greenhouse | grafanalabs
Postman | manual | https://www.postman.com/company/careers/open-positions/
Snyk | ashby | snyk
Okta | greenhouse | okta
Zscaler | greenhouse | zscaler
Palo Alto Networks | manual | https://jobs.paloaltonetworks.com/en/search-jobs/frontend/India/47263/1/2/1269750/22/79/50/2
CrowdStrike | workday | crowdstrike.wd5.myworkdayjobs.com|crowdstrike|crowdstrikecareers
Akamai | manual | https://www.akamai.com/careers
Dynatrace | manual | https://careers.dynatrace.com/jobs/?location=Bengaluru
New Relic | greenhouse | newrelic
Splunk | manual | https://www.splunk.com/en_us/careers.html
Red Hat | manual | https://www.redhat.com/en/jobs
DigitalOcean | greenhouse | digitalocean98
Twilio | greenhouse | twilio
F5 | manual | https://www.f5.com/company/careers
Nutanix | manual | https://www.nutanix.com/company/careers
Workday | manual | https://www.workday.com/en-us/company/careers.html
HubSpot | manual | https://www.hubspot.com/careers
Zoom | manual | https://careers.zoom.us/
Dropbox | greenhouse | dropbox
DocuSign | manual | https://careers.docusign.com/
Autodesk | workday | autodesk.wd1.myworkdayjobs.com|autodesk|Ext
Figma | greenhouse | figma
Canva | manual | https://www.canva.com/careers/
Miro | ashby | miro
Notion | ashby | notion
Asana | greenhouse | asana
monday.com | manual | https://monday.com/careers
Freshworks | smartrecruiters | Freshworks
Zoho | manual | https://www.zoho.com/careers/
Chargebee | manual | https://jobs.chargebee.com/
Druva | greenhouse | druva
Icertis | manual | https://iaaviz.fa.ocs.oraclecloud.com/hcmUI/CandidateExperience/en/sites/Jobs-at-Icertis/jobs
Whatfix | trakstar | whatfix101
HighLevel | lever | gohighlevel
Sprinklr | workday | sprinklr.wd1.myworkdayjobs.com|sprinklr|careers
Flipkart | manual | https://www.flipkartcareers.com/
PhonePe | smartrecruiters | PHONEPELIMITED
Razorpay | greenhouse | razorpaysoftwareprivatelimited
CRED | lever | cred
Groww | greenhouse-eu | growwreferrals
Zerodha | manual | https://zerodha.com/careers/
Meesho | lever | meesho
Swiggy | manual | https://careers.swiggy.com/
Zomato | manual | https://www.zomato.com/careers
Dream11 | manual | https://www.dream11.in/careers
Myntra | manual | https://careers.myntra.com/
MakeMyTrip | manual | https://careers.makemytrip.com/
Nykaa | manual | https://www.nykaa.com/careers
Paytm | lever | paytm
Juspay | manual | https://juspay.in/careers/
Pine Labs | manual | https://www.pinelabs.com/careers/open-jobs
InMobi | greenhouse | inmobi
MoEngage | trakstar | moengage
CleverTap | manual | https://careers.kula.ai/clevertap
Amagi | manual | https://www.amagi.com/careers/open-roles
Hasura | manual | https://promptql.io/careers
Tally Solutions | manual | https://tallysolutions.com/careers/
Darwinbox | workable | dbox
HighRadius | greenhouse | highradius
LeadSquared | manual | https://www.leadsquared.com/careers/
Policybazaar | manual | https://www.policybazaar.com/careers/
Acko | kula | acko
Delhivery | manual | https://www.delhivery.com/careers
Info Edge | manual | https://www.infoedge.in/careers/
Urban Company | manual | https://careers.urbancompany.com/jobs

# ---------- 101-200: Indian and global product companies ----------
Zepto | manual | https://www.zepto.com/s/careers
Blinkit | manual | https://jobs.blinkit.com/
Lenskart | manual | https://www.lenskart.com/careers-at-lenskart
Licious | manual | https://www.licious.in/careers/jobs
Cars24 | workable | cars24
Spinny | workable | spinny-valuedrive-technologies-private-limited
CarDekho | trakstar | cardekho
OYO | manual | https://www.google.com/search?q=OYO+rooms+careers+jobs
ixigo | smartrecruiters | ixigo
Cleartrip | manual | https://careers.cleartrip.com/
BookMyShow | trakstar | bookmyshow
Rapido | manual | https://rapido.bike/Careers
Porter | manual | https://porter.in/careers
Udaan | manual | https://www.google.com/search?q=udaan+B2B+careers+jobs
Purplle | manual | https://www.purplle.com/careers
Honasa Consumer | manual | https://honasa.in/pages/careers
ShareChat | manual | https://sharechat.com/careers
VerSe Innovation | trakstar | verse
Ola | manual | https://www.olacabs.com/careers
Apna | manual | https://www.google.com/search?q=apna.co+careers+jobs
BharatPe | manual | https://bharatpe.arthajobboard.com/browse-jobs
slice | kula | slice
Jupiter | keka | jupiter
Fi Money | manual | https://fi.money/careers
Navi | manual | https://navi.com/careers
Jar | manual | https://www.myjar.app/careers
INDmoney | manual | https://www.google.com/search?q=INDmoney+careers+jobs
smallcase | manual | https://www.google.com/search?q=smallcase+careers+jobs
Upstox | manual | https://www.google.com/search?q=Upstox+careers+jobs
Dhan | manual | https://dhan.co/career/
Angel One | manual | https://www.angelone.in/careers
Cashfree Payments | kula | cashfree
PayU India | manual | https://careers.payu.in/
Setu | manual | https://setu.co/careers
Perfios | manual | https://perfios.ai/careers/
M2P Fintech | manual | https://careers.m2pfintech.com/
Zeta | lever | zeta
Turtlemint | manual | https://careers.turtlemint.com/jobs
Practo | manual | https://careers.practo.com/practo/
Tata 1mg | manual | https://www.1mg.com/jobs
PharmEasy | manual | https://pharmeasy.in/careers/jobs/
Innovaccer | workable | innovaccer-analytics
HealthifyMe | manual | https://www.healthifyme.com/careers/
cult.fit | manual | https://careers.cult.fit/cult/
PhysicsWallah | manual | https://www.google.com/search?q=PhysicsWallah+careers+jobs
Scaler | manual | https://www.scaler.com/careers/
Classplus | manual | https://classplusapp.com/careers.html
Games24x7 | manual | https://www.google.com/search?q=Games24x7+careers+jobs
Mobile Premier League | manual | https://mplgroup.in/careers/
WinZO | manual | https://www.google.com/search?q=WinZO+careers+jobs
Atlan | ashby | atlan
Zluri | manual | https://careers.zluri.com/jobs
Sprinto | lever | Sprinto
Hevo Data | lever | hevodata
Kissflow | manual | https://careers.kissflow.com/
Zenoti | greenhouse | zenoti
Mindtickle | lever | mindtickle
Exotel | manual | https://exotel.com/about-us/careers/
Gupshup | manual | https://www.gupshup.ai/careers
Yellow.ai | manual | https://careers.yellow.ai/jobs/Careers
Uniphore | workday | uniphore.wd503.myworkdayjobs.com|uniphore|Uniphore
SirionLabs | greenhouse | sirionlabspteltd
Capillary Technologies | trakstar | capillary
Netcore Cloud | manual | https://netcore.ai/careers-list/
WebEngage | manual | https://webengage.com/current-openings/
Rocketlane | kula | rocketlane
Facilio | manual | https://facilio.com/careers/
Keka | freshteam | keka
LambdaTest | keka | lambdatest
Contentstack | greenhouse | contentstack
Rippling | rippling | rippling
Stripe | greenhouse | stripe
Databricks | greenhouse | databricks
Snowflake | ashby | snowflake
Coinbase | greenhouse | coinbase
Rubrik | greenhouse | rubrik
Harness | greenhouse | harnessinc
Tekion | ashby | tekion
ThoughtSpot | rippling | thoughtspot
Gainsight | ashby | gainsight
Apollo.io | ashby | apollo
Coupa | lever | coupa
Zendesk | workday | zendesk.wd1.myworkdayjobs.com|zendesk|zendesk
Airbnb | greenhouse | airbnb
Wayfair | manual | https://www.aboutwayfair.com/careers
DoorDash | greenhouse | doordashindia
ZoomInfo | greenhouse | zoominfo
Smartsheet | greenhouse | smartsheet
BlackLine | workday | blackline.wd108.myworkdayjobs.com|blackline|BlackLineCareers
Spotnana | gem | spotnana
Simpplr | greenhouse | simpplr
Kong | ashby | kong
HackerRank | greenhouse | hackerrank
Commvault | greenhouse | commvault
Couchbase | greenhouse | couchbaseinc
Informatica | manual | https://informatica.gr8people.com/jobs
Target in India | manual | https://corporate.target.com/careers
Lowe's India | manual | https://talent.lowes.com/
Tesco Technology | manual | https://www.tesco-careers.com/
Grab | smartrecruiters | Grab

# ---------- 201-245: developer-tool companies (boards verified 11 Dec 2026) ----------
OpenAI | ashby | openai
Anthropic | greenhouse | anthropic
JFrog | greenhouse | jfrog
ClickHouse | ashby | clickhouse
Redis | ashby | redis
Neo4j | greenhouse | neo4j
EDB | greenhouse | edb
Percona | ashby | percona
YugabyteDB | greenhouse | yugabyte
SingleStore | greenhouse | singlestore
Starburst | greenhouse | starburst
Fivetran | greenhouse | fivetran
Matillion | lever | matillion
Acceldata | lever | acceldata
Temporal | ashby | temporal
Anyscale | ashby | anyscale
Together AI | greenhouse | togetherai
Deepgram | ashby | deepgram
ElevenLabs | ashby | elevenlabs
Scale AI | greenhouse | scaleai
Labelbox | greenhouse | labelbox
Encord | ashby | encord
LaunchDarkly | greenhouse | launchdarkly
CloudBees | ashby | cloudbees
Sauce Labs | greenhouse | saucelabs
Perforce | lever | perforce
Sonatype | lever | sonatype
Black Duck | greenhouse | blackduck
Chainguard | greenhouse | chainguard
Orca Security | greenhouse | orcasecurity
Bugcrowd | greenhouse | bugcrowd
HackerOne | ashby | hackerone
Ping Identity | greenhouse | pingidentity
JumpCloud | lever | jumpcloud
Bitwarden | greenhouse | bitwarden
Sumo Logic | greenhouse | sumologic
SolarWinds | greenhouse | solarwinds
Vultr | ashby | vultr
Backblaze | greenhouse | backblaze
Vonage | greenhouse | vonage
Zapier | ashby | zapier
UiPath | ashby | uipath
Appian | greenhouse | appian
Mixpanel | greenhouse | mixpanel
AppsFlyer | greenhouse | appsflyer

# ---------- 246-312: other global companies hiring in India (boards verified 11 Dec 2026) ----------
Pure Storage | greenhouse | purestorage
Extreme Networks | lever | extremenetworks
Zeta Global | greenhouse | zetaglobal
Payoneer | greenhouse | payoneer
ConnectWise | greenhouse | connectwise
Tide | greenhouse | tide
OneTrust | greenhouse | onetrust
Celonis | greenhouse | celonis
Squarepoint Capital | greenhouse | squarepointcapital
PubMatic | greenhouse | pubmatic
Kaseya | greenhouse | kaseya
Saviynt | lever | saviynt
Sophos | ashby | sophos
Netskope | greenhouse | netskope
Truecaller | greenhouse | truecaller
IMC Trading | greenhouse-eu | imc
Roblox | greenhouse | roblox
Glean | greenhouse | gleanwork
Nasdaq | greenhouse | nasdaq
Airwallex | ashby | airwallex
Toast | greenhouse | toast
Scopely | greenhouse | scopely
Nium | lever | nium
Tower Research Capital | greenhouse | towerresearchcapital
Ivalua | greenhouse | ivalua
Speechify | greenhouse | speechify
6sense | greenhouse | 6sense
Zinnia | greenhouse | zinnia
Model N | lever | modeln
Zimperium | lever | zimperium
ChargePoint | greenhouse | chargepoint
Conga | greenhouse | conga
Reltio | greenhouse | reltio
MoonPay | lever | moonpay
Outreach | lever | outreach
Zuora | greenhouse | zuora
Yext | greenhouse | yext
Observe.AI | greenhouse | observeai
Jamf | greenhouse | jamf
Recorded Future | greenhouse | recordedfuture
Wrike | greenhouse | wrike
Taboola | greenhouse | taboola
Turing | greenhouse | turing
Xendit | greenhouse | xendit
Tamara | greenhouse-eu | tamara
Coursera | greenhouse | coursera
Adyen | greenhouse | adyen
Bloomreach | greenhouse | bloomreach
Crypto.com | lever | crypto
Verve | greenhouse | verve
EBANX | greenhouse | ebanx
Everbridge | lever | everbridge
Singular | ashby | singular
Navan | greenhouse | tripactions
Duolingo | greenhouse | duolingo
Salesloft | greenhouse | salesloft
Paxos | ashby | paxos
Lookout | greenhouse | lookout
Cresta | greenhouse | cresta
Delinea | ashby | delinea
Demandbase | ashby | demandbase
GoDaddy | greenhouse | godaddy
The Trade Desk | greenhouse | thetradedesk
Mindbody | ashby | mindbody
Skillsoft | greenhouse | skillsoft
Incorta | lever | incorta
Bazaarvoice | lever | bazaarvoice
# Added 11 Dec 2026: boards called live, each listed India jobs.
Sarvam AI | ashby | sarvam
SpotDraft | ashby | spotdraft
Gen Digital | ashby | gen-digital
Pocket FM | lever | pocketfm
FamPay | lever | fampay
Anaplan | greenhouse | anaplan
Glance | greenhouse | glance
Zynga | greenhouse | zyngacareers
Wise | smartrecruiters | Wise
Arista Networks | smartrecruiters | AristaNetworks
Unacademy | smartrecruiters | Unacademy
# Added 11 Dec 2026: no public board feed found; careers page checked (HTTP 200).
D. E. Shaw | manual | https://www.deshaw.com/careers
Media.net | manual | https://careers.media.net/
Highspot | manual | https://careers.highspot.com/
NetApp | manual | https://careers.netapp.com/
Synopsys | manual | https://careers.synopsys.com/
Electronic Arts | manual | https://www.ea.com/careers
Qualys | manual | https://www.qualys.com/careers/
Rapid7 | manual | https://careers.rapid7.com/
Pegasystems | manual | https://www.pega.com/about/careers
Deel | manual | https://jobs.deel.com/
Eightfold AI | manual | https://www.eightfold.ai/careers/
Ather Energy | manual | https://www.atherenergy.com/careers
Ola Electric | manual | https://olaelectric.com/careers
Khatabook | manual | https://khatabook.com/careers
Zetwerk | manual | https://www.zetwerk.com/careers/
MobiKwik | manual | https://www.mobikwik.com/careers
BigBasket | manual | https://www.bigbasket.com/careers/
# Added 11 Dec 2026 from the owner's Instahyre matches: boards called live, each listed India jobs.
CloudSEK | greenhouse | cloudsek
LogiNext | smartrecruiters | LogiNext
PriceLabs | workable | pricelabs
# Added 11 Dec 2026 from the owner's Instahyre matches: no public board with India jobs found; careers page checked (HTTP 200).
The Walt Disney Company | manual | https://join.disneycareers.com/global/en
Marriott International | manual | https://careers.marriott.com/
Delta Air Lines | manual | https://www.delta.com/us/en/careers/overview
Costco Wholesale | manual | https://www.costco.com/f/-/careers
Emirates NBD | manual | https://www.emiratesnbd.com/en/careers
REA Group | manual | https://www.rea-group.com/careers/
AirAsia | manual | https://careers.airasia.com/
Arctic Wolf | manual | https://arcticwolf.com/company/careers/
GreyOrange | manual | https://www.greyorange.com/company/careers/
Swimlane | manual | https://swimlane.com/careers/
Bidgely | manual | https://www.bidgely.com/careers
Suffolk Construction | manual | https://suffolk.com/careers/
Deutsche Bank | manual | https://careers.db.com/
Writesonic | manual | https://writesonic.com/careers
Tricog | manual | https://tricog.com/careers/
Birla Pivot | manual | https://www.birlapivot.com/careers
Liquide | manual | https://liquide.life/careers
OneShot AI | manual | https://www.oneshot.ai/careers
Kestra | manual | https://kestra.io/careers
Yieldmo | manual | https://yieldmo.com/company/
SentiLink | manual | https://www.sentilink.com/careers
TheraDriver | manual | https://theradriver.com/careers
Soulside AI | manual | https://www.soulside.ai/careers
Polybee | manual | https://www.polybee.co/careers
GoML | manual | https://www.goml.io/careers
India Health Link | manual | https://ihl.keka.com/careers/
# Added 12 Dec 2026: Workday board called live, listed India jobs (Bengaluru).
Altera | workday | altera.wd1.myworkdayjobs.com|altera|altera
`;

export const DEFAULT_COMPANIES = RAW.split('\n')
  .map((l) => l.trim())
  .filter((l) => l && !l.startsWith('#'))
  .map((l) => {
    // Only the first two " | " separate fields; Workday ids contain "|" themselves.
    const [name, system, ...rest] = l.replace(/\s*\|\s*$/, '').split(' | ');
    return { name: name.trim(), system: system.trim(), id: rest.join(' | ').trim(), enabled: true };
  });

export const SYSTEMS = ['greenhouse', 'greenhouse-eu', 'lever', 'ashby', 'workable', 'smartrecruiters', 'workday', 'rippling', 'keka', 'trakstar', 'recruitee', 'gem', 'freshteam', 'kula', 'apple', 'auto', 'manual'];

// The UI saves your edited list to config/companies.json. If that file exists it replaces the defaults above.
const FILE = path.join(CONFIG_DIR, 'companies.json');

// Boards that were wrong in earlier versions of the default list.
const OUTDATED = [['ServiceNow', 'smartrecruiters'], ['Visa', 'smartrecruiters'], ['Apple', 'manual']];

export function getCompanies() {
  let list;
  try {
    list = JSON.parse(fs.readFileSync(FILE, 'utf8'));
  } catch {
    return DEFAULT_COMPANIES;
  }
  if (!Array.isArray(list)) return DEFAULT_COMPANIES;
  // Your saved list wins, except where a company was still on "auto" (or on a known-wrong board)
  // and the defaults now have its verified board.
  const defaults = new Map(DEFAULT_COMPANIES.map((c) => [c.name.toLowerCase(), c]));
  return list.map((c) => {
    const d = defaults.get(String(c.name).toLowerCase());
    if (!d || d.system === 'auto') return c;
    const outdated = c.system === 'auto' || OUTDATED.some(([n, sys]) => n === c.name && sys === c.system);
    return outdated ? { ...c, system: d.system, id: d.id } : c;
  });
}

export function saveCompanies(list) {
  if (!Array.isArray(list)) throw new Error('Expected a list of companies');
  const clean = list
    .map((c) => ({
      name: String(c.name || '').trim(),
      system: String(c.system || 'auto').trim(),
      id: String(c.id || '').trim(),
      enabled: c.enabled !== false
    }))
    .filter((c) => c.name);
  for (const c of clean) {
    if (!SYSTEMS.includes(c.system)) throw new Error(`${c.name}: unknown system "${c.system}"`);
    if (!['auto'].includes(c.system) && !c.id) throw new Error(`${c.name}: board id / URL is required for ${c.system}`);
    if (c.system === 'workday' && c.id.split('|').length !== 3) throw new Error(`${c.name}: Workday id must be host|tenant|site`);
  }
  const names = clean.map((c) => c.name.toLowerCase());
  const dup = names.find((n, i) => names.indexOf(n) !== i);
  if (dup) throw new Error(`Duplicate company: ${dup}`);
  fs.mkdirSync(CONFIG_DIR, { recursive: true });
  fs.writeFileSync(FILE, JSON.stringify(clean, null, 1));
  return clean;
}

export function resetCompanies() {
  if (fs.existsSync(FILE)) fs.unlinkSync(FILE);
  return DEFAULT_COMPANIES;
}
