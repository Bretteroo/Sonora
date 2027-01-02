// The numbers Windows Media Audio is read with: its bands, and the codes its values are written in.
//
// Taken from FFmpeg (libavcodec/wmadata.h, and aactab.c for the one table it shares with AAC),
// Copyright (c) 2002 The FFmpeg Project, under the GNU Lesser General Public License, version 2.1
// or later. Each code is written here as its length and the number it stands for, one digit and
// two, in base 62 and in the order the codes themselves are in, which gives them all.

/* eslint-disable */

const C0 = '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'
const L0 = '317,92,62,60,19,17,10,7,6,5,5,3,3,3,2,2,2,2,2,2,2,1,2,2,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,' +
  '1,1,1,1'

const C1 = '403501754d8zd40e3zg7Ug6kg4xg7sf6Tf44f4lf4bb1ra0Xf4cf6ef71f7Gf4yf47f3Lf4Zf4wf6de5Qd2Yd2Xd2td2zd2ya7w90Ec5jd2ce62e3wb1ta0V' +
  '66w608957b5dc1Xd2ke8ne6Pb20b1wa0We3oe6Me5Oe83d5Jd5Ab1vb7Yb1qa5b77v80oe2Rg78i7gj7pj7rh6sf8xd2xd8Bd8jc5uf4Cf6Uf6gf4Af4Ff3Q' +
  'f5Xf8Ne3qe6Ke82e3ge6Qe3ie3Me6Zd5Gd6Nd5Ed2Ha8ka1280p80sb8qb1ud39d3nc2fb6B90J80n70d609a6yf85h6ah6bh7th7je3Ie6Re5Yd5Cd8Ac1U' +
  'd2Ad8098d80t70e505202b1Gc1Pc1Vb1sc6Eg7ng4Rg4Xg4Ig8Qg7ig8Ug6ig75g6nf4Df7ff6rf7ef8tf4pf4Sf4nf84f74f4ie8fe6Xe8Je3te3Te8ae2Q' +
  'e8Fc7yb21d61d32c8w95890Lb1Bd6Gf4dg6oh7qh7he3rc5na14e8He4ee3Ae8bd3ld2Kd8Ce4Lf79f7ac7za5c85590Mb1Fd5Kd36d8Dd2La1380q70f80x' +
  '80rc1Td34f6ff7uf8Rf7Oc23f4zf6vf4vf4Ef3Sf4mf8cf86f5Wf4Ye6Od5Rc2db5e90090Kb1Eb1xd2Je5Uf7Wg7dg7od5Dd3kb1A60a80u80v70g80wd3m' +
  'd2Wc1Sc7Ac5xc6Fd2Pe3ue3Fb1z90Nc24c5od5Md5Sc5pc1Rd41d33c1Qc2590O90Qa1gc8yd3fd2Ob1C50670hc2Ed5Fg6pg7Rg7Pg7Tf76f3Rb1Ha17f7I' +
  'f7Jf8hf8rf46f4Wf73f4Uf8Wf8Te4ue3He8ve4ke3Jd2Uc5sc2Fc5vb5ia18a19910887b1Dc1We3Gf4Kf6td5Ba16a1ld3bd3Wc29e8Ie3Ke8Ke5Ne50e6S' +
  'e4oe4f90Ra1fa1c80G70j70i60b453d3Zd5Ld81d5Tb1yc2Cc26e3Cf7bf7Ld2Nd3sd2Mc2ec2ub5ha1580ya1dc8ec2nc2ac2pb1Lb7xa8mb1If69f64f66' +
  'f4Qe52e4He3Oe51e4Te4re48e6he4qe7ce4je4ad38d7Dd49c3190T90Pa1ac2Gc2bb5f80C80zc27d7Cd2Vb5gb1Kd3dd2Sc5Hc2vc28c3Yc30b6Cb1Z70l' +
  'a1eb8sf4Og7Kg67e3Ue3Pe5Ve8Oe43e6Ve7F91198ia1me6We4he8ge4Gd3yd8ld6Id35c5ta1bc2hc5yb5ka1nc7Zc2sb5l80H70k40486xa1id3xd3jd3a' +
  'd3pc2jc2r90S80D80B85690Zc2Dc5rc5qc7Ba1k959b8ub88a6zg6ug6lg6mg7Sf6cf7Vf7Qf8Pf8Vf7mf4Vf4Pf4Nf72e6Ye7le42e63e4Be8Le4Me68e3N' +
  'e3Dd3hd60d8Gd2Td89d3Vc2lb1Mb1Ja1j50780Fd3ve7Mf77f6qc2gb22a1ha1oc2Zd3cd37c2oc2q80A90Y90U77X70mb1Nb1Yc5zc3Xb5me45e4se4Je6j' +
  'e4ge3Ee4te8pe7Ne7He8Se8Md5Zd8Ed7Ed5Pc2Ic2ic5Ic2wd3Be70f65f7kb6Da6Aa1pc2mc2Bb1Ob5wd6Hd6Jd3ed6La8o95a80I60c'
const L1 = '311,91,61,28,10,6,5,2,2,2,2,2,2,2,2,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1'

const C2 = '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'
const L2 = '181,110,78,63,61,62,60,61,33,41,41,19,17,19,12,11,9,11,10,6,8,7,6,4,5,5,4,4,3,4,3,5,3,4,3,3,3,3,3,3,2,2,4,2,3,2,3,3,2,2,' +
  '2,2,2,2,2,2,3,2,2,2,2,2,2,2,2,2,2,1,2,1,2,2,2,2,1,2,1,1,1,2,2,1,2,1,2,2,2,2,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,' +
  '1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,' +
  '1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,' +
  '1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,' +
  '1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1'

const C3 = '20245H65I68T60895Lh3kh9jhbph3YgfUgedg31g2Sgcdggmg6Bgeaffye1Bce2b0Hc7Md9Wf23f2shafic4i5fg2Gge3gaIc0Ve1zg86hd8hadf26d1ga0x' +
  'ce5f97f2ce1Kedsh6Th3Vh3Whcfh4dh3mhbuhbohanh4UhbNh3th4yh4zhgLhgJh4nh9lg6Eg8ag2Le1Lg9ggdtf9ac8Xfftf7Ze1EeeZe7Udeqg39g2Mg2T' +
  'g2Pgg0g88g9fggjfbifdLe7Vd1fe7We6afdOi5gi5aibcieni59idvi73i5jidqi5ii5ni41i9Gidji9Pi79i52id3icBi9zidIifrifDi9Nb0Iifbi7biaY' +
  'ifiifei7dh8Bh4oh3JheAh9phdPh3GheOh3jhcQh3Dh3fh3sg2IgaagaPg36e1Jdesd1i90oa0yc0Xf2uffEe69d90bdK80h40457F70ce1CffAh3Ai4Ok5w' +
  'k5Ej7Ag30d61cazdeud1me9Zgg3gabgfZhczh3od1jadma0zb0Jf2mf2gf29hgBh9Rhhah6Ud1hc0Z9cKa7IdaAdexh8qhd0halh3vh3yhbrh6Kh9uh3Hh3h' +
  'hbqhgKg37g87gaHgg8fc9ffvfbFe6bef1dd5f2bga9ggdectd1n97Ha5Oc0Yc5Wce7g6Fg2Og33gg2fcuf2heeXf2dg8djauj7hj8Ij7vj7Bj5Bj4Ejc08bB' +
  '90pef3e1If83f2qeaCdeBe1Mf2kj5DjbWj7Dj7qj8Fj5vj5ujckj9JjbZicmi54idEd7Pd1licUi5xi7gidaicjidJicqiebi56i70i7xi4Midliewi4Sifg' +
  'ib4i8Si4IiamiaribYi8RibyifFi4vhgNhgPh9rhh6hhch3Ch8xh8lh3ZheGheYhbSh74h8th4rh8rh43g2Vg2Ygcbffuf82fd6ea0ef7ccsb7K80i303506' +
  '7axa0Ad62dbDd1kg9dh48h3Qfbkfa3ffNedBebEdezc10b0Lb0Kc9VffCg89gbJg2Hggbgcag3lg8kgcwf2eef4b0M85K609aayc5Vc7NfdUhheh5chh2h3M' +
  'e93d1oh4qhgYhh1h6MhaRhdih3rheChdSh3Th9th6Ih9qh6Ygg1g8cg2Fggfg2Rffxf8190qa0BbdNb9Uf2affGebhgcPgaKf84f98f99c11f9bfa2e1Pgbm' +
  'g8bg6wggug6Cg2Df2jce9b8Wc5Xe1Hib3ib0iaVihgi5pi7cicEi9Bi9Ai7niasi8PidDibLichi5Ci5zibOib7i57hhbhbwh4ah7fh3Sheph9khdVhduh45' +
  'h3Ph3LhaWh4275J70d80j90rbbCb5Radra8Vh75h8nhdzhgXhgZhgWh3Xh9Qhajhceg38gaJg8hg9ege8gg9g8jg9hgcOfa4c13b0N9cVedxf2fffHef9e1T' +
  'd1rg8eg8gg3agergbng2NgghggAf2vfcve6gef5f2oggpi5bk7uk8Lj5yh4scecc12d7RdeDf2pf2rf2nf6qd1td7QffRh8mh4th8Ch8sh4WheUhakh4Qhf2' +
  'h49h8vh4ca0Ch4khagh4lhgMhh5h7ahcTh76ggrg9mgglgehe6ke6cffBg35hh9jc1jatj9Dj5re7Xd64ceec1490sbdQddffbjgacg9we1Nd91d1qb0OdeH' +
  'g3bggOggzg8Dgcxggoggeg34deFd9X90t95M80k8c570e60af2lfdoefaf2yfdXe1Se7Ye6fecMe6dd65e1Oea1ccLe2te1Yd1pc16j7yj7Cj9Ej8Ki55ibU' +
  'i7ti4AibRi4Dic3i8Ni7mi5oi7pi7iicIicpi7oi5tidciaXhgRheEh4Chaih4Ph9yh4xh4Fh4Bh4ph5hhh8hbMhawh9oh9shaTh46hd9hb6g8fgejg32ggg' +
  'g3Bga7g6HffWf85fdRffXf6nc15e1We6eeffe1Rcegc19c18c8Yg3cg3nffJf6rfbGeaDe1Xe94efcdeJa0Da5Pd63g3pg9igaOg3qg6RggvffLf2zfe0e1V' +
  'd1sb5SbdTb0Q77G50799Tadwd1vffOfdgffPf6pddneaEfa5h8zhbQhbThbvd66eaFe20efphbsh6Sh4Kh71h6Xh3IheKh4Rh3Uhh3hdbh4fh4ih3NheMh47' +
  'gbKgd7ggkgdy90ua0Eg6Qg3wffMe6ld1uffYg3ggaQefdf6sfcYf6zfcNc5Yc1b70169S80l900d1xe1Ueflc1ae1Ze1Qd1AdaBgaLg3iggiggtgcZgeygaN' +
  'ggCa0F70fb0Pc1cggcg3dgcyga8f6xf8iffKg9xj9Oj7wi9Fi58i9Ie95b0Rb7L9d4b5Tc7Of6vffQf6tf6AdeNceicbfbdWc17edGi5si5qibXi53icGib9' +
  'iclib8icHi5ki5dic2iaoib2icCidkd1wd67deTibbi5FiaZicnibai6Wi9Mi9Ki8Hi8QheSh4Xhd1h4LhcSh4Zh4Vh4Gh4ghf0hh4h4TheIh7sh4bhhhh9C' +
  'hbPh8uh44h4uh77h8yh5lh8Ah6Jh7ra7J7bd40588UhcAhb5haUhavgetggqggEgdpfble2iec8d9Yd7Sb0Tf6offTefhe21f2Aggngefc5Zbc690v80me96' +
  'efqg40gdhf6yf2Bf2Kfe6f2Ee28d1yb0SadAcelccWe6hfg6ggIi5ej5Aj5GhgQf6uf2CfbHf2Qc60abe60b8crefjecXdc7f2xh72haqh7lhgSefsdbgdeL' +
  'd68hgFh8Mhahhh7hcRhe1h51hf6h4Hh4wh7EhaSheWhfohcih3Kh8whekh4jh8phdYhbzggxg9ng3egh0ggHg3FggygccggDg9vg3ugevg3Ofg4ffSf2wfa6' +
  'c1de80efzd7TdeRe6jg8og4ef6G90wceoc8Zc1ef9cfg5f2ZfbIfg7faGefna0G95N9ded92e27g3zg6Og3xg8EggUggsggGggTggagaegemgdMf2Uf2Jf2W' +
  'ffVb5UbdZe25e6idePe22f6Df2Xd1G70g80na5Qb0Uefwe6me24ib1i7ji4Nicoi8Gi8OibVicDi7zicFh6Lh6Zhapd1DdeVadFb0Wd1Fh8Jh9Hhhdhe4hhf' +
  'h4hhbth50hbxh4Jhf8hcJhbAhd2h5mh4Yhfmh9Lh7kh7ehddhfkhfIh4mhcgh78g6Vg3RggVgaMg6Pg3Eg6NgdCgdHggwgeQ'
const L3 = '351,122,76,61,41,42,24,30,22,19,11,9,10,8,5,5,4,5,5,3,3,3,3,3,3,3,2,2,3,2,2,2,3,3,2,2,2,3,2,2,2,2,2,2,2,2,2,2,2,2,2,2,2,' +
  '2,1,1,2,2,1,2,1,2,2,2,2,2,2,1,2,1,1,1,1,1,1,1,1,1,1,2,2,1,2,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,' +
  '1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,' +
  '1,1,1,1,1,1,1'

const C4 = '20241R50682Y90pe3pf1fg4eg2Jf5af73f3rg2xi4li3Fi2Vi3De2oe63e3Vf6Ff43b0Da3074q60940480je3je6zf49i7ki7Ah68h60h6Ge6Ud6Ph5Uh4m' +
  'h5uh2Sh1Ph7lh7ih2Ng5fg5Hg4ng4Pg1og2Kf5Ge3me14g3zh7xi7wj7Fl7ul6nk6ef44d0Wf4Df3Ae1aa0w90q70eb55b0Fa1Zd0Xg3wg5Kg1pg6jf70f1g' +
  'c2ce2vf6Ch5ph5zh4Oh5sd3bc6Jc0Kc0Je2qe58d2md3Rh4Yh4Qh7gh7bg7hg6Me6V81U93Lb25c35c0Na4r80k60163K30352X61Sd4ve3Xg2Bg2Hf71c0L' +
  'c3Pd2le17e15c2dc0Mb6B92Zf1hg46g4Te16g6xg4og1zg4Le59c2ic2ee6Xe2rg2Ai5vi1Gi4Xi7sf1ie1ea0x90rb6Ef6sh3Ih7zh6fh7te3Wd11c2fa20' +
  '90s80l60a70fc37d3eh1Ih6ph69h5Zh1Fh7qh3Jh1Og6Og5lg2Ig5de1be3nd0Ye3Yg5ig2Gg5gh1Qh5Qd6Rb3Nd5Cf3tf45e4xc36b0Gb33a0y85A507a31' +
  'a6v90tc2gd3cg1xg5tg2Cg1wg67g4Ng7dg5jc6Le6Yf3uf74d0Ze19e5Dd57c62c2he1ch5Sh5Th6ch7Dh7ph5rh2Th7md3fb26c4td6Sh1Lh4kg4Gg1qg4d' +
  'g4ig6Ag5og6ua2171T60b91Xg5Mg2Ef48f1jf1kf1nf4Ff1lf6Kd6rd3db28a3M80m96gc0Oc56d10f5bg5Ng5ng7eg1Cg4Vg5Id3Sf75f6Ie4yd12d3gf4c' +
  'f3ve41e6Zf1mf5Fb0H81V70ga0za2290uc39e5Ee2se18e3kb27c2jd3Uj51j50i6oi5Wi5Xi5Yi1Hi52i3Eh5xh7nh4Zh5Ph2Uh7Bh1Nh1Bg5kg3yb6Hg6l' +
  'g7cf77e3sd2nd6Tf4ff5ef4Ef3Bb29a2340570h75460c508c0Qc00b4sc0Pc38e1de40f4Bh7Ei7yi3Hg5me3Ze4Ae2wd3Tc6Ng4Mg2Qg4pg2Wg2yg7ag6k' +
  'g5Jg5Lg5qg5cg4Uf4bf4Jb5Ba0Ac0Tf4af4He4Cd3od6we64f66h1Kh3Gh6mh5yd2pd3ib2ac3Qc3a90v80na0Ba6yh5Vh6dh7vh1Mg2Lg2Pg5Rg2Rg5Og2M' +
  'g53g1Ag5wg6ag7rg6bg4Rg7fc0Ub34c0Sg6tg6Df4Sf2Dg7oh1Jh7Cd3lb3O80oa32d4wf2zf1yf1sf1uc4ub0I91Y70i60da0Cf1vf3xf1rf76e3qe6id13' +
  'e4ze72b2b96q861c6hd2td2uc2kc0Rg1Eg4jg1Dg6Qg2Fg7jg4Wg2Og4hg4gf1tf78f79f3Cf47f5hf4Kd3hc0Ve42f4If65d6Wa0Ea2481W'
const L4 = '113,68,49,42,40,32,27,15,10,5,3,3,3,3,2,2,2,2,2,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,' +
  '1,1,1,1,1,1,1,1,1,1,1,1,1,1,1'

const C5 = '80qb14c1pd4Nd4Ra0S90B70f80p80ua0Of5jf3pf2Jf4rf2cf2sf2Mf5zd49e1Xe2rc3Sd1Hd1Ma0Wb1bc1kd5od1F90Ha6kb3Ic3Wc1h80r93yh6eh33g67' +
  'g3jg2Ag2Fg2Zg31g35f6jf6Kf2zf5Df2xf3ge27e6re5xc1ic1la0U83w94F90Gc1gc1ye28e26d6Ac1qa0R90C80sa0Qa4Gd44g38h3mh2Tf5Sf2Qf4Cf5K' +
  'f5Ce2ke5ye4hb15a3Bd4Wd4Sc3Xb4Ia0Tb19f4ug32g3le6De1Ye62e4ae6Fd1Kd1Se6Gg3kg3ig3ag3eg5Pg5Gf6Qf68f4lf2vf4vf5Bf4qb3M40350573v' +
  '70g60990F90Df2qf6Le4oe53e4nc1jb1ca0X90I80v90Ec4Kc3Rb6qb3Od60f69g5Ng3be57c5n70hb18b3Ne52e5de55e20e5re5ce4je4gb3Ld4Xf6nf63' +
  'f5af3oc4Lf2Sf4Df4pf2Cf6vf5ef5Ff4df2Ef6Ne5we5ve54a10e4ie4kd6ld1Gd6Cc3Yc1za3D96g70j70i70ke56e5id1Lc48e5se2be2Ie1Zd5pd4Ua0Y' +
  '93za12b3Jd47g5fg3dg3cg5Vg4yg6Rg6Yg6Wc6ha5la0Z20250664E60ac6zc1xc6wg6Tg5Jg2Rg4xf6Xf2Vf6Mf2Pf2Bf2Oa6ob1ob3Kb4Jf6xf3hf3sf3t' +
  'e29e2he2ge2Le2if5Af5980x70ma11b1ed1Ue6Je2Dc42a4Hb1de6te4bd1Vc1r80w80ya13b3Pb6sd4Ve2pf5gf2yc1sb5Za3C60b70l85Ya3Ec43f2Gf4c' +
  'f6Uf6bf6cf5Xf6Pf5Tb1fe2oe2ad25c1tc1Bc3Zc1Nc1Rc1Jc1O83x80z70n60c50740140490Jc1Ac1ue2me4ed4Td4Ye6He58a3F93Ab1me2le2Ne2Ke6I' +
  'd1Td1Wa0075k60db1nc4Qc40d61d45c1Dc1Ec4Oc4Mc1Pc41c1Cb3Vh39i5Qi4zg5Ug3rg30g2Ug65g6Vg70f2Wf2wf5Of5If4Bf6Bf5Lf6ff34f6af6df4w' +
  '80Aa3Ge51e64e5Ee6me5ue2fd46c1vc6yc1wc1Qb5ma3H90N90K60e43u70od5qf66g6Sh6Zh5Re4te2ne6ie2ee6Od4Zd21d6pe5tf2uf3fc1Id2jd23b3U' +
  'a1ad22d24f5bf2Yf3qf2Xf3nf5Me2te36e4se4me2He2de5hd5090L90M90Pb3Td6Ee4ff5Hh5Wh4Ag37c4Pa1790Vb6ub3Qa1670t508'
const L5 = '214,72,42,40,18,4,4,2,2,2,2,2,1,1,2,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1'

/** The codes of the coefficients, in pairs by how many bits there are to a sample: [codes, how many runs each level has]. */
export const COEFFICIENTS = [[C0, L0], [C1, L1], [C2, L2], [C3, L3], [C4, L4], [C5, L5]]

export const EXPONENTS = '10Y30X40Z40W41050V51160U61260T61371470S71580R81680Q81780P91890O90N919a1aa0Ma1ba0La1ca0Kb1eb1db1fb1gb0Jb0Hc0Ic1hc0Gc0Fc1i' +
  'c0Ed1jd0Dd1kd0Cd1le0Be0ze1ne0xe0Ae0ye1me0wf1pf1rf0uf0vg1og0tg0qg0rg0sg0og1qh0ph0mh0ni1si0li0ji03i01i02i00j1Aj1Bj1Cj1Dj1E' +
  'j1Tj1zj1tj1uj1vj1wj1xj1yj1Gj1Nj1Oj1Pj1Qj1Rj1Sj1Mj1Hj1Ij1Jj1Kj1Lj1Uj06j08j09j0aj05j1Fj1Wj1Vj04j07j0fj0gj0ij0kj0hj0bj0cj0e' +
  'j0d'

/** How the noise in a high band changes from the one below it, less 18. */
export const GAINS = 'a0pa02a0ra0090v90u80n80780t80q70o50a40c50k60m708a0xd0wd05d0yd0zd0Ad03c0190490690s40i40g50l50940b40j30e30f30d30h'

const B22050 = [[4,8,4,8,8,12,20,24,24,16],[4,8,8,4,12,12,16,24,16,20,24,32,40,36],[4,4,4,8,4,4,8,8,8,8,8,12,12,16,16,24,24,32,44,48,60,84,72]]

const B32000 = [[4,4,8,4,4,12,16,24,20,28,4],[4,8,4,4,8,8,16,20,12,20,20,28,40,56,8],[8,4,8,8,12,16,20,24,40,32,32,44,56,80,112,16]]

const B44100 = [[4,4,4,4,4,8,8,8,12,16,20,36],[4,8,4,8,8,4,8,8,12,12,12,24,28,40,76],[4,8,8,4,12,12,8,8,24,16,20,24,32,40,60,80,152]]

/** The bands of version 2, by rate and then by how long a block is: 128, 256, or 512. */
export const BANDS = [[44100, B44100], [32000, B32000], [22050, B22050]]

/** The critical bands of hearing, in Hz, which the rest are made from. */
export const CRITICAL = [100, 200, 300, 400, 510, 630, 770, 920, 1080, 1270, 1480, 1720, 2000, 2320, 2700, 3150, 3700, 4400, 5300, 6400, 7700, 9500, 12000, 15500, 24500]

/** The ten numbers of a curve, each from a table of its own. */
export const CURVES = [
  [1.98732877, 1.97944528, 1.97179088, 1.96260549, 1.95038374, 1.93336114, 1.90719232, 1.86191415],
  [1.9726, 1.9608316, 1.94982586, 1.93806164, 1.92516608, 1.91010199, 1.89232331, 1.87149812, 1.84564818, 1.81358067, 1.7762007, 1.73265264, 1.67907855, 1.60959081, 1.5082965, 1.3312033],
  [1.9010911, 1.86482426, 1.83419671, 1.80168452, 1.76650116, 1.7281632, 1.685027, 1.63738256, 1.5850158, 1.51795181, 1.43679906, 1.33950585, 1.24176208, 1.12260729, 0.96749668, 0.74048265],
  [1.76943864, 1.67822463, 1.59946365, 1.53560582, 1.47470796, 1.41210167, 1.34509536, 1.27339507, 1.19303814, 1.09765169, 0.98818722, 0.87239446, 0.74369172, 0.59768184, 0.4316863, 0.17977021],
  [1.43428349, 1.32038354, 1.21074086, 1.10577988, 1.00561746, 0.90335924, 0.80437489, 0.70709671, 0.60427395, 0.49814048, 0.38509539, 0.271068, 0.14407416, 0.0021991, -0.16725141, -0.36936085],
  [0.99895687, 0.84188166, 0.70753739, 0.57906595, 0.47055563, 0.36966965, 0.26826648, 0.1716338, 0.07208392, -0.03062936, -1.40037388, -0.25128968, -0.37213937, -0.51075646, -0.64887512, -0.80308031],
  [0.2651528, 0.06313551, -0.0887208, -0.21103548, -0.31069678, -0.39680323, -0.47223474, -0.54167135, -0.6144474, -0.68943343, -0.76580211, -0.85170082, -0.95289061, -1.06514703, -1.20510707, -1.37617746],
  [-0.53940301, -0.73770929, -0.88424876, -1.0111793, -1.13389091, -1.26830073, -1.42041987, -1.62033919, -1.10158808, -1.16512566, -1.23337128, -1.30414401, -1.37663312, -1.46853845, -1.57625798, -1.66893638],
  [-0.38601997, -0.5600935, -0.66978483, -0.76028471, -0.83846064, -0.90868087, -0.97408881, -1.03694962],
  [-1.56144989, -1.65944032, -1.72689685, -1.7785774, -1.82203011, -1.86220079, -1.90283983, -1.94820479],
]
