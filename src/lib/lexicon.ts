/**
 * The words a lost and found has to know. The same lines are in
 * supabase/migrations/20261226010000_search_alerts_claims.sql, and a test keeps them equal.
 *
 *   group/family: words   things. One family is one thing, a group holds things people mix up.
 *   group/: words         loose words that could mean anything in the group
 *   #colour: words        a word may belong to two colours
 *   @brand: words         a word may be a brand and a thing
 */
export const LEXICON = `
audio/earbud: airpod earbud earpod earphone earpiece
audio/headphone: headphone headset
speaker/speaker: speaker soundbar
bottle/bottle: bottle flask canteen hydroflask nalgene owala stanley thermos tumbler yeti
bottle/cup: cup mug
bag/backpack: backpack bookbag jansport rucksack knapsack
bag/handbag: purse handbag clutch tote crossbody satchel
bag/duffel: duffel duffle gymbag drawstring
bag/: bag pouch fannypack
clothing/hoodie: hoodie hoody sweatshirt crewneck pullover sweater jumper quarterzip
clothing/jacket: jacket coat fleece parka puffer windbreaker raincoat blazer
clothing/shirt: shirt tshirt tee jersey blouse polo
clothing/trousers: pants jeans trousers shorts leggings sweatpants joggers skirt dress
clothing/: clothing clothes
phone/phone: phone cellphone smartphone iphone android pixel galaxy
computer/laptop: laptop macbook chromebook thinkpad computer notebookpc
computer/tablet: tablet ipad kindle ereader
stylus/stylus: stylus applepencil
glasses/sunglasses: sunglasses shades rayban
glasses/glasses: glasses eyeglasses spectacles specs
passport/passport: passport
goggles/goggles: goggle goggles
wallet/wallet: wallet billfold cardholder coinpurse purse
card/id: id studentid
card/license: licence license
card/bankcard: debit visa mastercard creditcard
card/: card
key/key: key fob keychain keyring keycard bottleopener
charger/charger: charger chrgr cable adapter adaptor cord plug magsafe
charger/powerbank: powerbank battery
usb/usb: usbstick flashdrive thumbdrive harddrive
watch/watch: watch smartwatch fitbit garmin applewatch
hat/cap: cap visor
hat/beanie: beanie toque
hat/: hat
hand/glove: glove mitten
neck/scarf: scarf shawl bandana
book/notebook: notebook journal planner binder moleskine sketchbook folder
book/book: book textbook novel paperback hardcover
jewelry/ring: ring
jewelry/necklace: necklace pendant chain locket
jewelry/earring: earring stud hoop
jewelry/bracelet: bracelet bangle anklet
jewelry/: jewelry jewellery
umbrella/umbrella: umbrella brolly parasol
calculator/calculator: calculator calc ti
shoe/shoe: shoe sneaker trainer boot sandal slipper slide cleat heel
medicine/medicine: medicine medication med prescription rx pill
medicine/inhaler: inhaler epipen puffer
makeup/makeup: makeup cosmetic cosmetics lipstick mascara
lunchbox/lunchbox: lunchbox lunchbag tupperware
helmet/helmet: helmet
lock/lock: lock padlock ulock
ball/ball: ball basketball football volleyball soccerball
racket/racket: racket racquet
instrument/instrument: guitar violin trumpet flute clarinet ukulele saxophone
pen/pen: pen pencil marker highlighter
toy/toy: plushie teddy
towel/towel: towel
#black: black blk charcoal
#white: white cream ivory
#gray: gray grey silver charcoal metallic
#blue: blue navy teal turquoise aqua cyan indigo
#red: red maroon burgundy crimson
#green: green olive teal turquoise mint khaki
#yellow: yellow gold golden mustard
#orange: orange coral
#purple: purple violet lavender lilac
#pink: pink rose rosegold magenta fuchsia coral
#brown: brown tan beige khaki camel
#clear: clear transparent
@apple: apple airpod earpod iphone ipad macbook applewatch applepencil magsafe
@android: android samsung galaxy google pixel
@samsung: samsung galaxy
@google: google pixel
@beats: beats
@bose: bose
@sony: sony
@jbl: jbl
@hydroflask: hydroflask
@stanley: stanley
@yeti: yeti
@owala: owala
@nalgene: nalgene
@northface: northface tnf
@patagonia: patagonia
@nike: nike airforce
@adidas: adidas
@champion: champion
@jansport: jansport
@rayban: rayban
@casio: casio
@ti: ti
@fitbit: fitbit
@garmin: garmin
@hp: hp
@dell: dell
@lenovo: lenovo thinkpad
@toyota: toyota
@honda: honda
@ford: ford
@bmw: bmw
`.trim().split('\n');

/** Words written apart, or several ways, that are one word above. */
export const PHRASES = `
air pod=airpod
ear pod=earpod
ear bud=earbud
ear phone=earphone
head phone=headphone
head set=headset
back pack=backpack
book bag=bookbag
hand bag=handbag
gym bag=gymbag
duffel bag=duffel
drawstring bag=drawstring
fanny pack=fannypack
hydro flask=hydroflask
bottle opener=bottleopener
water bottle=bottle
pill bottle=pill
lap top=laptop
mac book=macbook
i phone=iphone
i pad=ipad
cell phone=cellphone
apple pencil=applepencil
apple pen=applepencil
apple watch=applewatch
smart watch=smartwatch
rain coat=raincoat
t shirt=tshirt
sweat shirt=sweatshirt
quarter zip=quarterzip
ray ban=rayban
sun glasses=sunglasses
card holder=cardholder
coin purse=coinpurse
credit card=creditcard
debit card=debit
bank card=creditcard
student id=studentid
student card=studentid
campus card=studentid
campus id=studentid
school id=studentid
library card=studentid
meal card=studentid
access card=studentid
swipe card=studentid
id card=id
key card=keycard
key chain=keychain
key ring=keyring
power bank=powerbank
portable charger=powerbank
battery pack=powerbank
usb stick=usbstick
usb drive=usbstick
flash drive=flashdrive
thumb drive=thumbdrive
hard drive=harddrive
memory stick=usbstick
note book=notebook
text book=textbook
e reader=ereader
asthma pump=inhaler
asthma puffer=inhaler
baseball hat=cap
make up=makeup
lunch box=lunchbox
lunch bag=lunchbag
u lock=ulock
north face=northface
air force=airforce
rose gold=rosegold
see through=clear
`.trim().split('\n');

/** Ordinary words that are one letter away from a word above. They are not typing slips. */
export const NOT_SLIPS = new Set((
  'adapted apply banana battle beach beast block casino chair charge charter cheat compute computed debut earning flash globe greek grove ' +
  'highlighted locked maker market marion marked meditation planned plant pulse pursue rocket scary shade shape share shall shift short sport style table tower trailer trained ' +
  'unlock violent while witch write').split(' '));
