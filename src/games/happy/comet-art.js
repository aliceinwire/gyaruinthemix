import { createCanvas } from './canvas.js';

// Native body pixels. Keep the cockpit, lamps and pipes on the common chassis
// anchors so passengers, indicators and exhaust effects follow each view.
const colors = {
  '#': '#0c061e',
  z: '#241535',
  k: '#40205e',
  v: '#6128ae',
  p: '#934cff',
  l: '#c493ff',
  w: '#fffcf4',
  i: '#dcdeff',
  a: '#9693ce',
  d: '#56527c',
  y: '#eafd39',
  o: '#ffad25',
  r: '#ff3954',
  b: '#a51a56',
};

// Half of the square-on view, mirrored at the centre of the rear panel.
const rear = [
  '              ##############',
  '            ##iiiiiiiiiiiiii',
  '           #iidzzzzzzzzzzzz#',
  '          #wa#zzz######zz#zz',
  '         #wa#zz##kkkzzz##zz#',
  '  ####  #wa#zz#zddzzzzzz#zz#',
  ' #wiyy##wa#zz#zdzzzzzzzzz#z#',
  ' #adkk#wi#zzz#dzzzzzzzzzz#z#',
  '   ##kaa#zzz##zzzzzzzzzzz#z#',
  '    #wiw###zz###############',
  '   #wwiiiaaaaaaaaaaaaaaaaaaa',
  '  #wwikvvaaiiiiiiiiiiiiiiiii',
  '  #wikpvkkvvaa##############',
  ' #wiavvpppvvkkkvvvvvvvvvvvvv',
  ' #wwiiiiiiiiiiiaaaaaaaaadddd',
  '#wwwwwwwwwwwwwwwwwwwwwwwwwww',
  '#iaaappvvvvvvvvvvvvvvvkkkkkk',
  '#llvp#######################',
  '#pvvk##brrr#brr#zzzzzzzkkzzz',
  '#vvvk##rowr#ror#zzzzzzkppvzz',
  '#vvkk##ryor#ror#zzzzzkppvvzy',
  '#kkkz##brrr#brr#zzzzkppvvzyw',
  '#zkkk######################y',
  '#piiwwwwwwwwwiiiiiiiiiiiiiii',
  '#kvvppiwwwwwwwwwwwwwwwwwwwww',
  '##kvvpyyyoaiiiaaaaaaaadddddd',
  '##kvvvvpyy###aaiiaa#########',
  '##zkkvvvvvv##i####i#z#d#z###',
  '##zkkiiiiii##a####d#z#i#z#d#',
  '#dz##wwwwww###addd###za#z#i#',
  '#dz##yyyyyyyy#########d###a#',
  '#zz##zzk####################',
  '#zdzzzzdz###################',
  '#zzdzzdzz#',
  ' #zzzzzz#',
  '  ######',
];

// Broad near wheel, tapered intake and a foreshortened rear deck.
const corner = [
  '              ######################',
  '             #iwwwwwwwwwwwwwwwwwwwwa#',
  '            #ia#zzzzzzzzzzz#zzzzzzzkd#',
  '           #wa#zzz######zz#zz######zda#',
  '          #ia#zzz#kkkzzz##zz#kkkzzz##aa#',
  '   ##### #wi#zzz#zdzzzzzz#z#zdzzzzzz#za#  #####',
  '  #wiyy##wi#zzzz#dzzzzzzz#z#dzzzzzzz#zza##yyiw#',
  '  #dkkk#ii#zzzzzz###########zz########zzakkkd#',
  '   #aiwwiaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaiiiw#',
  '  #wiwwwwikvvviiiiiiiiiiiiiiiiiiiiiiivvvaiiww#',
  ' #wiakvppwiwvvkvvvvvv#############vvvvvviwwwww#',
  ' #aa#zvvvpiwwiiaaaaakkkkkkkkkkkkkkkaaaaaiiiiiii##',
  ' #a##zkvvvppiiwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwww#',
  '#dz#dz#kvvvvvpiaaaaiiiiiiiiiiiiiiiiiiiiiiiiiiiiiiia#',
  '#z#iia#kkvvvppiwwwwwwwpppppppppppppppppppppppwwwwwwwa#',
  '#zaiwd#kkkvppviak######################################',
  '#zawyad#kvppvvia##brrr#brr#zzzzkppvvzyzzzzzzzz#rrb#rrb#',
  '#zawyad#kkvvvvia##rowr#ror#zzzkppvvzywyzzzzzzz#ror#ror#',
  '#zaaid#zvviwivva##brrr#brr#zzkppvvzzyyzzzzzzzz#rrb#rrb#',
  '#z#dd#zvpw#zz#vk#######################################',
  ' #zzz#zvy#diia#kwiiiiiiiiiiiiiiiiiiiiiiiiiiiiiiiiiiiwik#',
  '  ###kvy#zaawi#zvppvyyoaiiwwwwwwwwwwwwwwwwwiiioyypppvz#',
  '     ##kzzdiiyd#kvvvpyy##aaiiaa###########aaiiaa#yvvvk#',
  '       #zzaiwyad#kvvvvv##i####i#z#d#d#d#z#i####i#vvvkk#',
  '        #zdiiyad#kiiiiw##a####d#z#i#i#i#z#a####d#iwiik#',
  '        #zzaawi#z#yyyyy###addd###za#a#a###addd###yyyy#',
  '         #zdiia#zz###############################zddz#',
  '          #zzzzdzz##############################zzzz#',
  '           #zzzzzz#                           ######',
  '            ######',
];

const profile = [
  '                                         #######',
  '                                         #yiiia##',
  '                ######                    #kzzia##',
  '             ###iiiiw#  ####     ####      #kzzia##',
  '         ####wwwiiid## #zzzz#   #zzzz#      #kzzia##',
  '   ######iwwiiapvvvkk###zzzz#   #zzzz#       #zzzia##',
  ' ##wwwwwiiaappvvvvvkk###zzzz#####zzzz#########zzzzia#######',
  '#wiiaaapppvvvvvvvvvkkkzzzzzzzzzzzzzzzzzzzzzzzzzzzzziawwwww####',
  '#wwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwiiwwww###',
  '#iaaaaaaaaaaaaaaaaaaiiiiiiiiiiiiiiiiiiiiiiiiiiiiiiiiiiiiiiiiiwwww###',
  '#rrrro##iivvvvvvviwpppppppppppppppppppppppppppppppppiwwwwwwwwwiiwwwww##',
  '#bbb##wi###########wvvvyyyyyyyoopppppppppppppppppppiwaa##########wwaaiww##',
  '#kkk#wia##zzzzzzz##ipppvvvyyyyyyyyyoooppppppppppwwiaaaa##zzzzzzz##ywwwwi#',
  '#vv#wia##zzaiwiazz##ivvvvvvvvvyyyyyyyyyyyyyyooowwiaaaa##zzaiwiazz##yyyyyya#',
  '#vp#ikk#zzaiiiiiazz#iivvvvvvvvvvvvpppppppkkkkkkwiakkkk#zzaiiiiiazz#vvvppvk#',
  '#p#iak#zzai#zyz#iazz#iapvvvvvppppkkkkkkkkwwwwwwiakkkk#zzai#zyz#iazz#pvvvkk#',
  '#k#akk#zdizyz#zyzidz#aippppkkkkkkwwwwwwwwwwwwwiakkkkk#zdizyz#zyzidz######z#',
  '#k#vkk#zai#zywyz#iaz#kiiwwwwwwwwwwwwwwwwwwwwwiavkkkkk#zai#zywyz#iaz######z#',
  ' ##vkk#zai#yz#zy#iaz#kawwwwwwwwwwwwwwwwwwwwwiavvkkkkk#zai#yz#zy#iaz#wwwwia#',
  '  #kkk#zdiayzzzyaidz#iayyyyyyyyyyyyyyyyyyyyyyavvkkkkk#zdiayzzzyaidz#yyyyyyk#',
  '   #####zzaiiiiiazz################################kkk#zzaiiiiiazz#########',
  '       ##zzaiiiazz##                                  ##zzaiiiazz##',
  '        ##zzzzzzz##                                    ##zzzzzzz##',
  '          #######                                        #######',
];

// The right turn has a wider far lamp. Match its indicator mask.
const rightPanel = [
  '###brr#brr#zzzzzzzzkppvzyzzzzzz#brrr#brr#',
  '###ror#ror#zzzzzzzkppvzywyzzzzz#rowr#ror#',
  '###brr#brr#zzzzzzkppvvzyyzzzzzz#brrr#brr#',
];

function paint(sprite, pattern, origin, direction = 1, dy = 0) {
  const ctx = sprite.getContext('2d');
  pattern.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      const color = colors[row[x]];
      if (color) {
        ctx.fillStyle = color;
        ctx.fillRect(origin + direction * x, y + dy, 1, 1);
      }
    }
  });
}

export function cometArt(art) {
  const blank = (sprite) => createCanvas(sprite.width, sprite.height);
  const cars = art.cars.map(blank);
  paint(cars[0], rear, 0);
  paint(cars[0], rear, 55, -1);
  paint(cars[1], corner, 0);
  paint(cars[2], corner, 55, -1, 1);
  paint(cars[2], rightPanel, 1, 1, 17);
  const sideCar = blank(art.sideCar);
  paint(sideCar, profile, 0);
  const parked = cars[3].getContext('2d');
  // The front axle sits one pixel further back in the parked pose.
  parked.drawImage(sideCar, 0, 0, 52, 24, 0, 18, 52, 24);
  parked.drawImage(sideCar, 53, 0, 23, 24, 52, 18, 23, 24);
  // Restore the two original crew members in front of the parked car.
  for (const [x, y, w, h] of [
    [18, 0, 35, 25],
    [26, 25, 9, 9],
    [40, 25, 10, 7],
    [24, 34, 10, 5],
    [22, 39, 12, 5],
    [38, 32, 13, 7],
    [36, 39, 15, 5],
  ])
    parked.drawImage(art.cars[3], x, y, w, h, x, y, w, h);
  return { cars, sideCar };
}
