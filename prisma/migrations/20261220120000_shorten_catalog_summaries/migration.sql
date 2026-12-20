-- SHA-256 of the entire stored UTF-8 value, including internal whitespace.
-- Catalog snapshots d04092c7, 5200724e and b44555bc include retired workouts
-- and both versions of the swim guidance. Copies can lack catalogWorkoutSlug.
CREATE OR REPLACE FUNCTION is_legacy_catalog_summary(value text) RETURNS boolean
LANGUAGE sql IMMUTABLE STRICT AS $$
  SELECT encode(sha256(convert_to(value, 'UTF8')), 'hex') IN (
    '4c3f5b8076009fa7f08b8df69571bb23cfd3f20de77001244057c8a666e0844d', -- gentle-spin-30
    '753be0bb97e6a3e408b85c59b567ee1cb6c7e7e06bc72f5790be796eddedc0c2', -- legs-flush-45
    '39e79ab57d240d73d6e2bd76cad92b27f1adef7e4a789f432311d39aad4dcfe0', -- recovery-spin-with-cadence-play-45
    'c6b70a0273f5fefb30c1f04d06df9371c6015f2ec2fd8f5c574aebf71ba542cd', -- day-after-reset-60
    '42c020ae9a04eff0a64e7eb26ace4b8e1ed3c6007c20605ebc108d9f1bc1f4fe', -- loosen-up-spin-ups-30
    'd562398f3703c9ad16b0f96124bd0ccba51625842d287de56c16f96d184d57eb', -- slow-roll-75
    '07da9b72dc1df15aa1ab26aa0e2c5677edf41be2d4dec6078ddd7b7c6c079bdb', -- steady-aerobic-hour-60
    '700cec1a67f72fdb8da2d368e6f7448a6d3a90fae26fe77e344ce9222288a4c6', -- compact-aerobic-builder-45
    '7d6177664d90fa2df2467ea1d83ae1e02e6bd3e1ab27f859d490624eadf754a8', -- aerobic-base-90
    'a99c8c558e14d9252a97e613becfbf201998b98dc39defedaa0843a74a0d67ef', -- stair-step-endurance-75
    'e0431fcab4b9225fdf528d07842e5ed1dbe5dcdd17b648fdc8faacbb7153a8c3', -- endurance-with-tempo-touches-90
    '1d1f1fe8a358f4e3b2d3792baf92abeac3925e534e626873be2a44ea001e04b5', -- two-hour-aerobic-steady-120
    '324c5a50662554fe22faade9e960507363283a8228389de8257826bf551949aa', -- endurance-waves-110
    '571f8b7bb1b35d5ea0cff583ac7869027c90b0c8fad0289de0b24b2a9b3470b7', -- long-aerobic-day-150
    '5bb94a712f50751bbd70f0eaa8020dbc6f1ce42f51a35060da0b15f2e56d3874', -- long-progressive-build-165
    '0a981398c8f0790ac119cdd735a6988f821621cfc6b0c25036360334a27c558d', -- three-hour-base-ride-180
    'fd3d2363ff6f29be547d9ed9933036e7cd20d895ce99867458bf7a4d383a2250', -- first-steps-tempo-60
    'f861a68978c1a3dc2e6091dd1b61a2e9fb84c5a1a887f57c476f288feda6dc96', -- four-tens-at-tempo-75
    'ce57d5750601400bcbae674e76736bae911929053b0b51b84030a023de95ad64', -- tempo-trio-90
    '854e7f9b26cd1c7dc536d453da06d32444ce3f97f0c1f63ebb97f60d1583d75b', -- rising-tempo-90
    '339a51e82699043c859257eecb5ce5b07c04fbcb5a7b7220395cb7390e1884aa', -- tempo-with-bursts-90
    'c6bd34f4c8b5dcf57aa09d8ad06d6f6e612f3b596e6b0e9f792590442f2b8b8c', -- long-tempo-pair-95
    '8af131da83216f31ff52b73a1e664e7eb901041cc3f4966ca1be213f592fc6b1', -- tempo-long-haul-120
    'c0ca14aa2fc5b57a0652bded29325f47157aa23c010a36b743e062a16233d2d0', -- quick-spin-up-primer-20
    'a96b368c5f162bf99a9a38dd0c58af4535d15af3e909aaf59f03a08dbdacfc27', -- high-cadence-spin-ups-45
    'de8bb992dd6700e94b01960f8fa70226d46885930fa070cb8098222fbf950df9', -- one-leg-at-a-time-smoothness-45
    '00e050045a03d4aa9acb24a2f42f11592d72871b466733abfc4eb98758f8e25f', -- cadence-ladder-endurance-90
    '953611e042a8b6379816813ca6ca14fa2799f9529a6c1b8fc4e5a1781579aea7', -- cadence-pyramid-60
    'eba9eeae1da883c096879e92e84c31bac214ee6ff9993bd92b01b6a371ed256f', -- torque-and-spin-60
    'd75291fc0b02b1101c0c89e5fb71219a2a2b51d377decb29c3b94b552d972aa1', -- race-day-openers-30
    'e79aa6270ed1e9ccc65c7f0aab2c30a588cf25f4222c27604398f56ab2d9d630', -- step-ramp-test
    '19c2cbb4f3fe5f5c6035ee3e117b70b01c4e90beef16fe89bd020f1d44659ad6', -- twenty-minute-ftp-test-66
    'a524090b0ac94a12a83a2dc5224ce1cac96093806a6e5b61c76079358d678419', -- double-eight-test-56
    '9255d30bb7b1962688555675ee3db12fe73a7edffeb866dacaff5f43b2fa22c0', -- warm-graphite
    '049ea286b0178baba834066beb7820f59bf979625929fef10fb3deef39552dfa', -- thread-the-reed
    '3711ee98855725a088fe515478883a0237ad2621cc997dddc26dbff3b7b2479d', -- silt-and-sunlight
    '65a36f18844bab5ead874f8e8792bcafdf61b67219de5fc6cc46ee91cf6947c5', -- spindle-arc
    '2527946044757d74bccfb9d795f511de53f96dc224f61db2a4d35217b38fa909', -- double-flume
    'cf80472fb3ee8f8ba163dba1d4a3c7a8ff402a467d4ca216520a9b3cf32f7394', -- pressed-flax
    '6bc2d1d9e6b9ea2115d01957a1d79df143d6b797ff523f8cdec55b4eb2def916', -- long-bobbin
    '52e8a5abf0e05ed1c54c44ab87a440176ecc4812170b7831c76879ae726bab82', -- saffron-causeway
    'a4dd78dd4cd74c984254132162f813eb57793b898813c729bdbbf4c116e3bb5a', -- mercer-line
    'a16383174a38bbdcff1e8fe9756f88401a492dbd265c60fa65915eb9ee8d9b47', -- close-set-type
    '67110ac84f683c4e3315f5e7342923cbbceb2fa8224f42efc7d436815f085e8b', -- four-pencil-marks
    '2647d96dbd9f4be49ac4d72f1aa25591e419f24926805a589268afcd72a1655a', -- ink-density
    'd66dc8f3d3c51ed7d2348b27a538b031ea6cea94bddabc7c386c2cd815b40659', -- slate-ledger
    'c21ee31e1a56928c7863889a09585115ea3d983de9dd30a59f5ead669cb77e2c', -- copper-triptych
    '87ac7e7a661427b58b219d45ba0d54d70fa979e0e5caba044fb0d5bdc59252d5', -- riveted-tempo
    'e9e62d7fe917164a8c66e0d211df04378afaf85ab879585416aad5d9f29c4bbb', -- lamplight-return
    '47e2e0cef12eeff8d4ae5fe95b7b6fc88dd6f45a4ad7fe9a53feb4b108904a2f', -- hinge-and-hush
    '247073bac03c9fcb82cb1e910754441996e6199e8f4dda53e189d5999be0f36d', -- two-ink-colors
    '5789e0e179a1bff0247a6d226f57e79830caf472c9e203cb3a372075368053df', -- notched-axle
    '8fc7114b68086bac460481c7f2e66b15a23184866b618bc1eed465466ebbdb59', -- relay-of-shadows
    '94001b2201a7028bfb9384516c342e3ad96d1c8bdbc6137919d03304b18ca6e5', -- braided-ballast
    'c878624c97bfa9ec5ebb29431bddb2e2d2bdbed68de848afdd639e303b8c5469', -- needle-switchback
    '7f4924a4b7d5295f210dc17f65a3cdc0154ad93ed7c30c3eb9877b0986028302', -- breakwater-echo
    'f1271e38f2ad0523dc46408063cafad46cbfa405a86f00b3739e096fac3f2186', -- chalk-gearing
    '8ea80b09b481519f0c4f5998fd34936eaa632c30c32141748c2f522e17b787a1', -- quarry-posture
    '9596ef5a90e24d1740c451fe8aa315a3fbdc8ba2c5a99cd8b55d3771f95d2446', -- granite-footing
    'e6b9cc9d0c9499c0bc811f503563cd098e15c0a0da196ef5b417bdf8744a48bc', -- three-stone-terrace
    '43e0053b9fb4559b1ed759e2b34b0cfd8acd7df2f7f2022b3c807307faee63d4', -- mortar-and-moss
    '6b873afe6d4223865aa4c30c3d59106bd1c81bf47786a7dd613e281c394e4298', -- folded-escarpment
    'cf9d8e79398123913d8e73759d2b8b524b6155d8b016ec81e76b80651db5536e', -- last-light-on-shale
    '8ac620c1f120a60ed65f6475d4fcd37ac57bae3f4e2663752b86bde472876fa0', -- bellows-primer
    '396760072175f7c0c2637ccd3d3fb520d184b117157f7a0d5feaebbf8b7a7b44', -- crosswind-bellows
    'f87ae39ea04bccd20391dbffa8318d1321e38fb7231b003995bad965954fd0d1', -- narrow-hinge
    '0ab3c351a2ea870487613e41765d1b45fc05fb4c2cc530fb1ec14fed48df7268', -- close-grain
    '575943887b038a6ede3fcfa25646450bb8f85e09df71f30259d0fe7c45a5a0fb', -- three-minute-switchbacks
    '31f9f1dfd931310f8174710c8263310380242147af22b7d691a840c8dad587fb', -- four-minute-ridge
    'd4cba3cf2eaa7817dd83a5b2f3183c4e955f0b6da887c14762bbb83df92639b4', -- long-roof
    '2c09f332f2aff202b8f519bc7999b575defe14d4eb60e8fec86897ef5de0b63f', -- twin-minute-gantries
    '481cbb481ce48b4a104eec12e4a0e369e714fa53326c4c0eefd9a1009f1d29ee', -- falling-ridgeline
    'c6e2a12a0b52341548f212c7543f9caafd2f0a0bd9c5a79e3eed85c21b510f69', -- quick-lit-climb
    '449ecc7edbdf663df8920d24c15d9e29a075dfbebe42efb7f579b00e387943f7', -- vented-plateau
    '37cd997b7378489abcc515df04aa5930ecf09e9b184e465924c702798e76aef8', -- minute-matchsticks
    '475b520bd6ba3df550cf146b61519e85d2e3cb27506a542d15fec05daeee903b', -- furnace-drafts
    '8425168d422bee3bbfca4f97486238f310115bed119815b4a28a1fafafa49bf5', -- ten-second-airlock
    '24adb21d64d1dec883c3fed80f7e3d7d56d4e4286e0284149a93f70a8ea66492', -- copper-shears
    'a1295a1faed4c38d809c97dccd26f8b5923b035f795a9b2db0ba3b8883bab656', -- sliding-fuse
    'c1b74e53470be4d331f579296d6164a5c8fd3cb9f2e7ebcb48223c722132a281', -- last-lap-matches
    'eb08058114c0e5bbb18f509a954d0628228930c494e5edbd7c2c504674b2b13a', -- rolling-toe-in
    'a37bc18ac0255a762e09f35a11600985e78d38a9ee3e1160e2016e7bf91bc249', -- pedal-rise
    '8d65ed6b6ba2119678329eba3609cc2c75b30ed65d61033764bf58c20a0d9c29', -- flywheel-strike
    '96a4518657146cc2c23192c613f7ffcf948548668d2521f37d006ea19f755f6e', -- gantry-launch
    '309a2a9dc0c2de1bec5de78da78c008903d45c38018a55e094cb5844b2e1a4a5', -- high-gear-release
    '78965dac62baa58fa34cfd1d53fa0f41cde2e5ef9aad6a93818ebab0ed3a9a32', -- two-gear-sparks
    '39bbefd055e2e457a1d8793850db6309e1bda0724d6c24be191c5135ad91e500', -- quiet-road-sparks
    '15f0484912706ec6c5be08203eae7adbbf76e438cef81453e0e2b3bb79996981', -- corner-exit-thread
    'ed817a0c384cec19f1b09526a1e2054332e7a7f5984963a5277cf77109f7e40e', -- headland-relay
    '4bc9a35febbe6ef590cdd9096d623cd07a664e0b2e09ca485114213e5980e8b2', -- outer-ring-rehearsal
    'c025a69bbf48b5f1ae8a1c8610760fc879ae64cabeb48a8511095e3a52abe019', -- far-marker-finale
    'b7e78b5cfffeb224b5e9a7c804804c0c41ac5c47b724279447a2633ad2e1ced4', -- bike-intervals-90-5x10-lt2
    '1b63572814b8b8984d84961b50d37524c52cf37a62d3842850b4487dac437906', -- bike-intervals-90-6x10-lt2
    '7e77cc41fbad5d6934e23577fe91d9dc0ddf0f441c65c4048bc2faa6bfd9909b', -- bike-intervals-90-8-and-4-lt2
    'de38b144b957289fdf2463d2c4f39e23f0a3111428f36d91385935426dd415c7', -- bike-intervals-90-45-15-vo2
    'df458d9a89d67f2996b58a42d79da51b77a4d33301b7f08cd181b585705fca7a', -- bike-intervals-120-5x10-lt2
    'd4fd209a0b600520fe44c80a4c4763b58c32b7529f03adfa4a227f6bedafe275', -- bike-intervals-120-6x10-lt2
    'f915ccbdd240737205c004b3bdd350b65c4d5577f822bb3f83dfc26782a8ee14', -- bike-intervals-120-8-and-4-lt2
    '2aa3bd34918fcc1c5d81691e93429570b7c44415608ea8e61f84d83f363f50a9', -- bike-intervals-120-45-15-vo2
    'd3eb2e1d95b2b84275245177cb2d00c8f0eae71267245cddc523c9741fd4c98c', -- recovery-ride
    '7389d99e572abcbd8e71283c88e36c89229de70f8c33db1218295d8729f65439', -- easy-ride
    '4605e6d4238d70a69cab8b6f3fd1af6be07fa2df545423bb16a44ab5b59efbc5', -- long-ride
    'a36cbff209f97df7f02a068bb81d41c4ae64714f626b8b71095e9fb707722fbc', -- brick-ride
    '937252da6a69a344eaac5eb3b989f434a13c70850754a44e32947f078f782ffd', -- run-intervals-75-5x8-lt2
    '0ee19070f7f7e13817e2c99e29bf98a03655678ecfb3399f9402a5964b293a04', -- run-intervals-75-8x4-lt2
    'dc2ced8f978d6efe9ec016aaba7dfcc3fb43790601fda704722cdb67d5692bad', -- run-intervals-75-40-20-vo2
    '07563a09ddd6f11f2f9f84498b079febdb52492c2a81f04318860fe5d9595ebf', -- run-intervals-90-5x8-lt2
    '7a9de0e9133af5371cf7d51eacb9a34118b3748943a56ec32fd33cd868ffa476', -- run-intervals-90-8x4-lt2
    'ddc367d9e05d1b82fe7edeea72457c32b7f29ac9c0836f92b30edfc8b866a6cb', -- run-intervals-90-40-20-vo2
    '6c66170ca1f3d801ee32b73afbc4d019f6128439ad8b4fa47f47e42ff4f6a671', -- recovery-run
    '40b4b5441b79454d03af993d634aed95aa244f878ca978ed5982db40cb3f94d6', -- easy-run
    '68c4baef5b08540b342b1cf7339e5305ea400282d5a5c3b2e1dc0633da838748', -- long-run
    '5e4b8c34da3796aba56d18e104fe21fff34b155c2929f4cd2176791c58fd6069', -- brick-run
    'af4b506e50ca4d23b5c6891ea7779a678b4212ad76885cc4654a6627989ffffd', -- swim-intervals-60-10x200
    '00c3713669dc69b17b1e541b89e1caca940fe6b2e6d08085f3040547fecd00b7', -- swim-intervals-60-20x100
    'e826f74ebdbc167734ed6189ccce36ac26655d71fca887434126763b727521dc', -- swim-intervals-60-40x50
    'd103f110e748cf90397de3da967863cf6fb0a318a0a5e72e13d29215cb7f1bef', -- swim-intervals-90-10x200
    '2bd10b8dbbfa45fdd2b6ac53d3dac0833fc13e4e4677714fbc25d00614e22c07', -- swim-intervals-90-20x100
    'ea266c4f27e525eadba4507b1c1acd0c7eab00cb84ed378b2a75f26dc218fd9e', -- swim-intervals-90-40x50
    'b0cfe59d75c0e12847a4705c5aed528a75ff23cafe3394357ddbebae55ab053b', -- swim-technique
    'ff0d5084050c980dc0c5e8379007a1f26443998b8fe90044781ac11be89681e1', -- morning-swim
    '255074dfcc2ecea659b87a580c5c935b118499d2bc339ceab406f74caa4cc05d', -- swim-technique
    '7cbeb01470d6b5c595f9cc52c32c3c595dfd058877a669add9d5aca67d68e394' -- morning-swim
  );
$$;

-- Old servers and restored editor drafts can still submit the old value.
CREATE OR REPLACE FUNCTION shorten_catalog_summary() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  NEW."summary" := split_part(NEW."summary", E'\n\n', 1);
  RETURN NEW;
END;
$$;

CREATE OR REPLACE TRIGGER shorten_catalog_summary
BEFORE INSERT OR UPDATE OF "summary" ON "Session"
FOR EACH ROW WHEN (is_legacy_catalog_summary(NEW."summary"))
EXECUTE FUNCTION shorten_catalog_summary();

-- Leave updatedAt intact for optimistic edit checks.
UPDATE "Session"
SET "summary" = split_part("summary", E'\n\n', 1)
WHERE is_legacy_catalog_summary("summary");
