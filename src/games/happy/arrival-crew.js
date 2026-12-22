import { createCanvas, Path2D } from './canvas.js';
import { PHOTO_SIZE } from './arrival-art.js';

// Sprite outlines in the native 1254px illustration. Keep the profiles, the
// loose hair, the space between the legs and the arm against the rail.
const driver = `
M665 308 Q689 296 692 324 Q701 331 706 350 L711 349
L707 353 Q708 356 718 362 Q721 365 715 370 L718 373
L715 377 Q721 377 718 383 L720 391 Q723 402 712 401
L698 402 Q692 402 691 419 Q720 410 728 424 Q734 432 733 462
L738 466 L745 462 L742 468 L753 468 L748 472 L761 481 L755 480
L760 493 L754 489 L755 509 L764 532 L759 551 L761 569
Q791 586 784 606 L784 623 L775 637 L781 636 L777 643
L783 644 L777 650 L781 658 L773 659 L771 674 L764 670
L759 682 L756 678 L748 694 L740 699 L746 724 L734 727
L717 792 L730 807 L725 818 L729 825 L724 836 L728 853
L728 866 L736 924 Q692 896 646 877 L650 858 L651 846
L655 832 L648 800 L664 787 L664 713 L657 710 L622 795
L626 809 L615 821 L609 839 L606 857 L544 839 L560 810
L558 798 L576 784 L589 696 L578 704 L583 691 L570 695
L582 686 L573 684 L573 663 L562 661 L568 655 L549 646 L554 643
L544 637 L551 634 L549 623 Q524 612 530 590 Q526 585 537 575
L544 556 Q532 544 544 524 Q519 530 523 559 Q516 534 543 520
Q527 487 560 482 L566 464 Q561 466 549 476 Q548 468 559 463
Q527 454 521 492 Q517 457 547 455 Q555 440 573 435 Q550 444 534 433
Q545 437 562 431 Q550 415 575 401 Q565 406 575 390
Q571 378 594 360 Q570 373 571 392 Q563 363 592 359 Q594 339 605 331
Q605 319 618 319 Q639 301 665 308Z
M547 514 Q535 493 558 486Z
M566 428 Q562 417 577 408Z`;

const navigator = `
M832 342 Q850 325 872 334 Q886 331 905 345 Q920 358 915 377
L906 378 Q911 384 923 390 Q926 394 918 396 L923 401
L918 405 Q926 405 922 412 L924 420 Q925 429 915 428
L902 429 Q896 429 895 439 L913 435 L913 438 L939 434 L931 439
Q950 442 955 457 L948 453 L956 474 L951 471 L955 490 L949 486
L951 500 Q971 526 949 548 Q947 561 963 591 L976 666
Q983 664 981 674 L987 678 L986 684 L990 687 L990 698
L1016 698 L1031 705 L1037 719 L1027 718 L1018 721 L1005 717
L976 719 L972 708 L964 705 L965 698 L957 694 L954 684 L957 678
L950 660 L950 696 L952 711 L946 708 L917 814 L913 836 L917 857
L934 864 L929 868 L940 875 L931 876 L937 889 L929 888 L929 898
L922 895 L918 945 Q935 985 922 996 Q938 1017 930 1024
L930 1046 Q949 1051 943 1064 L887 1069 L884 1055 L884 1071
L865 1071 L865 1043 L852 1022 L858 1016 L849 1004 L859 970
L853 952 L856 902 L845 889 L849 887 L843 879 L850 877 L848 867
L865 855 L871 856 L867 825 L868 720 L863 739 L840 817 L824 850
L840 858 L834 860 L839 874 L833 873 L836 886 L829 882
L820 899 Q819 942 804 958 L806 978 L801 986 L807 1005 L802 1015
L805 1031 L798 1044 Q811 1049 807 1057 L774 1060
L790 1022 L789 991 L783 986 Q780 973 745 939 L757 879
L753 874 L757 859 L752 859 L767 846 L762 844 L785 837
L796 811 L793 744 L798 709 L785 706 L793 696 L788 690 L789 679
L780 684 L784 668 L779 671 L792 654 L786 657 L800 642 L797 641
L814 634 L803 624 L805 620 L796 616 L800 607 L794 610 L803 592
L797 592 L819 580 L816 569 Q796 546 797 531 L789 542 L792 522
Q780 511 797 489 L794 479 Q762 463 766 424 L754 412
Q744 394 762 381 Q751 354 772 345 Q769 329 786 330 Q794 308 815 317
Q829 319 832 342Z
M941 649 Q932 617 923 569 L929 614Z
M765 409 Q752 394 768 388Z
M768 445 Q762 439 774 423Z`;

// The hand rests on the near rail. Continue only its free end to the
// edge of the widest view. The two figures are drawn at native size.
export function crewSprite(image) {
  const sprite = createCanvas(950, 800);
  const ctx = sprite.getContext('2d');
  ctx.translate(-490, -290);
  ctx.save();
  ctx.clip(
    new Path2D(`M604 728 L1004 720 L1065 721 L1065 773
    L1062 773 L1061 940 L1015 937 L1017 771 L604 761Z`),
  );
  ctx.drawImage(image, 0, 0);
  ctx.restore();
  ctx.drawImage(image, 1065, 722, 189, 52, 1065, 722, 189, 52);
  ctx.drawImage(image, 1065, 722, 186, 52, 1254, 722, 186, 52);
  ctx.clip(new Path2D(driver + navigator), 'evenodd');
  ctx.drawImage(image, 0, 0);
  return { sprite, image };
}

// Offsets and visible edges of the parked cars in the 1280px paintings.
// The hood, pop-up lights and spoilers sit in front of the crew.
export const framing = {
  hokkaido: [
    -53,
    48,
    '456 824 Q565 837 638 884 Q649 881 693 884 L690 922 Q724 948 749 980 L751 989 L758 995 L756 1039 L739 1090',
  ],
  'hokkaido-replay': [
    -148,
    44,
    '430 800 L654 783 Q670 783 653 833 L663 868 L669 933 L690 943 L683 989 L659 1018 L677 1037 L667 1064',
  ],
  'hokkaido-pit': [
    -8,
    47,
    '486 814 Q680 851 793 984 L794 992 L801 997 L799 1049 L783 1103',
  ],
  tohoku: [
    -8,
    41,
    '491 815 Q694 854 799 965 L800 974 L806 980 L802 1025 L786 1098',
  ],
  'tohoku-deck': [
    -8,
    46,
    '482 807 Q691 851 793 964 L794 973 L801 980 L798 1024 L782 1095',
  ],
  'tohoku-pole': [
    -27,
    62,
    '441 835 Q655 867 773 995 L774 1006 L781 1013 L780 1059 L763 1121',
  ],
  kanto: [
    -4,
    62,
    '488 842 Q691 878 795 994 L796 1002 L803 1008 L800 1055 L785 1120',
  ],
  'kanto-podium': [
    -17,
    54,
    '495 833 Q573 849 635 882 Q654 876 715 884 L712 926 Q755 960 783 994 L785 1004 L791 1009 L789 1054 L770 1117',
  ],
  'kanto-cover': [
    -5,
    62,
    '490 844 Q691 879 795 994 L797 1002 L803 1008 L800 1054 L785 1121',
  ],
  chubu: [
    -10,
    60,
    '492 845 Q563 859 641 888 Q664 874 730 881 L726 934 L789 994 L791 1004 L799 1011 L795 1059 L778 1118',
  ],
  'chubu-workshop': [
    -29,
    65,
    '444 840 Q659 864 770 996 L771 1004 L779 1010 L776 1056 L758 1124',
  ],
  'chubu-keys': [
    -6,
    38,
    '457 757 Q690 808 802 939 L802 946 L810 953 L807 1001 L781 1083',
  ],
  kansai: [
    -11,
    53,
    '452 833 Q693 869 792 992 L793 1001 L801 1007 L797 1055 L780 1110',
  ],
  'kansai-meet': [
    -8,
    58,
    '490 839 Q694 871 795 997 L795 1004 L802 1011 L800 1058 L782 1118',
  ],
  'kansai-portraits': [
    -6,
    63,
    '493 845 Q692 882 795 995 L797 1003 L804 1009 L801 1057 L781 1122',
  ],
  chugoku: [
    -148,
    44,
    '430 805 L636 793 Q656 791 644 828 Q666 850 666 909 L693 926 L686 977 L671 1009 L681 1029 L665 1068',
  ],
  'chugoku-invitation': [
    -9,
    46,
    '493 814 Q693 855 793 965 L794 975 L802 981 L798 1028 L780 1105',
  ],
  'chugoku-wake': [
    -92,
    59,
    '451 842 Q624 872 707 988 L708 996 L716 1002 L713 1049 L694 1119',
  ],
  shikoku: [
    -9,
    48,
    '469 819 Q671 852 793 979 L795 987 L802 993 L799 1040 L781 1107',
  ],
  'shikoku-relay': [
    -4,
    60,
    '498 845 Q693 875 800 997 L801 1004 L808 1010 L805 1056 L786 1120',
  ],
  'shikoku-pit': [
    -8,
    42,
    '487 810 Q696 850 794 968 L795 976 L801 982 L799 1030 L781 1101',
  ],
  kyushu: [
    -11,
    55,
    '490 843 Q563 856 641 887 Q671 875 729 883 L723 937 L791 998 L792 1007 L799 1012 L796 1054 L777 1115',
  ],
  'kyushu-prize': [
    -27,
    39,
    '451 771 Q679 836 775 961 L775 967 L783 973 L780 1023 L760 1097',
  ],
  'kyushu-custom': [
    -33,
    54,
    '429 829 Q643 858 778 979 L780 988 L785 993 L780 1044 L757 1114',
  ],
  ishigaki: [0, 36],
  'ishigaki-friends': [
    -6,
    43,
    '486 812 Q593 833 664 871 Q688 864 750 870 L744 924 L800 978 L801 989 L808 994 L804 1044 L788 1103',
  ],
  'ishigaki-journey': [
    0,
    38,
    '499 754 L519 751 Q519 745 557 749 L622 760 L620 804 Q722 864 799 952 L801 961 L810 968 L807 1018 L787 1097',
  ],
  tokyo: [
    -11,
    61,
    '488 845 Q681 877 791 998 L792 1005 L800 1011 L796 1058 L778 1121',
  ],
};

// Keep the central sunset plate intact at Ishigaki. Only the margins
// beneath the title and the footer transition into the destination art.
export function drawSunset(ctx, image) {
  const [, y] = framing.ishigaki;
  ctx.save();
  ctx.translate(0, y);
  const fade = ctx.createLinearGradient(0, 310, 0, 1180);
  fade.addColorStop(0, 'transparent');
  fade.addColorStop(0.09, 'black');
  fade.addColorStop(0.97, 'black');
  fade.addColorStop(1, 'transparent');
  ctx.globalCompositeOperation = 'destination-out';
  ctx.fillStyle = fade;
  ctx.fillRect(0, 310, PHOTO_SIZE, 870);
  ctx.globalCompositeOperation = 'destination-over';
  ctx.drawImage(image, 1180, 0, 74, 1254, 1180, 0, 100, 1254);
  ctx.drawImage(image, 0, 0);
  ctx.restore();
}

export function drawCrew(ctx, { sprite }, name) {
  const [x, y, car] = framing[name];
  if (name === 'ishigaki') {
    // Restore the unshaded hair at the top edge and the cuffs near the bonnet.
    ctx.drawImage(
      sprite,
      0,
      0,
      575,
      sprite.height,
      490 + x,
      290 + y,
      575,
      sprite.height,
    );
    return;
  }
  ctx.save();
  ctx.clip(new Path2D('M0 0 V690 L' + car + ' V1280 H1280 V0Z'));
  ctx.translate(x, y);
  for (const [centre, floor, width] of [
    [794, 1056, 94],
    [905, 1067, 103],
    [1038, 938, 80],
  ]) {
    ctx.save();
    ctx.translate(centre, floor);
    ctx.transform(width, 0, 15, 17, 0, 0);
    const shadow = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    shadow.addColorStop(0, '#08031af0');
    shadow.addColorStop(0.44, '#160b33bb');
    shadow.addColorStop(1, '#10041e00');
    ctx.fillStyle = shadow;
    ctx.fillRect(-1, -1, 2, 2);
    ctx.restore();
  }
  ctx.shadowColor = '#1b0d2d88';
  ctx.shadowBlur = 12;
  ctx.shadowOffsetY = 4;
  ctx.drawImage(sprite, 490, 290);
  ctx.restore();
}
