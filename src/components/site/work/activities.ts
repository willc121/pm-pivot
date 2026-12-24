// 1,882 activities from the public Garmin page, packed to just what the drawing needs.
// Three characters each: days since the one before, then kind and line length together.
const ALPHABET = "#%'()*+,-./0123456789:;=>?@ABCDEFGHIJKLMNOPQRSTUVWXYZ[]^_abcdefghijklmnopqrstuvw";
const PACKED =
  "SfD%;b%gV%:5%es':q#fM';1%;A%:S);p%=:%>7'=B(=n%;E(?K'>4'>B(=G(e%%;I(eF'e^#;A'eH#??*e=#d,#fP'f,(fA%eD(eP*eP%e>.en'f,'e:5ea'eD(e>(f*%ee%f%,eo%f4(e7#fQ'f0*e9#>O'f#%f)'gD'fP%fi'f_%eY%f?%fh(fa'e?#fW(eS%eh#eF%f')fa%gG'f0%eU#eW'g*'eh'eo*fg%ec%g)'e2%gD'e.(e0'fM#el(ec*et%e])fQ'ed*>R(gg,fu%fI,eA#=h(eG%ff(fZ#fM(k4'fQ'eF'f9'?T-eC,f[%fr%eK'e;#)%''P%fW'fD'f#%(?-dh)dP'Eu(ff%f_%fr'gV%f_'fl%g>'fP%hK'fN%f,'g9'fO(g*%fj#e,%da%e?+fo%fn)BT%Dc%BT%D;#Bp%BC%?K#Cd%F?/fj'gC%;8%gY'gG(hK'ef%g?)dD#g/'gK'fs(in*e;#f''i+'g#'h2(jN,h/+g*-nC6dd%;S';5'ei'=A'e_)ej);-(fG-e_%f3'AM(f]'fu*f6'ek(f]%d^)g*(f;)dk%f;(gi*fH(fR'ft'fo'g](e]#eZ)ea(ed*f>)fl%f8'gA'g%*fh%fT%fL(gD%er'g=(dp#eZ#do%?9(fu'el%e]%ks'ea))E%Sn'fl(gG%)5'fi#e^)f_'h(#fk(fY%fC#hB'+_)gH)gY'(5%9#(Hk)gA'g='iX+g?%ff+gI%f%'fW'gG'gI#EH(gp(fd(en'h['g#+kl2gU%f?*h3%eC)hA'gD'fu+gN(hE(gn'g+%fP'ht%gF*,^)gA%fk,hU%hP'fP%+(%fT'hq(h#)*('g>%ig*+5%f9%gR(ho(+4%f['gX%,m%-=('k#)]')q',*))*'ff'0],gA(h6(i%(g@'h#,fa'g7%hk'gC(i5(f8,h[(fj(hg'gT'hJ,fO'fS#e](i.'g:).P2hJ%+M*gI)g+(g9#g:%fK%.C%fJ'i8%fG',U%)I%h]'g?'f7#e5#f2'*Y%*w'*4'*(%*T%+1('N%*I#)+%*9(gh#+B(gb%*N#*P%*i%+''i_(fq#*;%*e'+D'g4%)8%+''-q%*K((Z%(c%(d#+p%)H*)]'+/%+E'f2%ft(.Z2)K#+c'+,)*S%*n(h8((l#fr%*1(*I))t%/d)hd()p%+-*'g#'L%47.f6>g3#)Q()B%er)*E(*Q))3,(e%.t,)S%fJ(g4%)]#)k%.%-2*.fh4gP+)^%hV'fN')OAep)eo+g;-gLCes2eL%e+%ev%eR(fo)eR'eC)fH%er)dj4e(%e7#e((ej#eH'db#ea%e^(e^0eD#e?#eH-g')e;/fT%fk'e5#eU-en#ft(f?(gm(fR2g@+f[%gA%fI)g>+gE%fR'g.'hq%fC'g.'eo'eo%gB'g_%e.+gs#ds%gN'es)e2#d_'dL#eZ%eF#eD(fs#er(g4(gA)fV#gF%gV'hS)fl%g>*h3+g7@(V%)U%,N()>*fM%gw'g?)(N))E%)p%(d+,2+(r-P^/@v'A>'R)+S:#?/*go(Rn,=,%R2%g3+Rv'fb'O?#OH)(Z#R]))d'):'ek(Pl'U,#OS%OL#f4)A%*)Q'fW+-J)(c#SL)'d'(A%(K'*3%fb(fi%V1#+.%T,'Pp'hV%Q,#gD'g2%T3%'s%ft#U+%+)'Uf')G%fG#U+#fL'+o*fK#SU(eR#eE#eC#dT(SJ)Uk%fL%fE%Sk%fL%RQ%fM((]'fL')B%TF%g)%(]'f]#dn%RS#)*'Qs#SO%)/%SG'S=')d%Rc(R-%f0%R''Sh#)^%R-%h-%Qu#(R'Qk#St'Rp#St():%S,%(G%QP%Sf'SB(S^'*?#g)%Sg%R(#*?(R9#So%X>%QB%QE'S5')_%TO%P=#TE%)^(fL'Qq'Sn(fD#S,')L%Sd%(l%SW'eJ(SO)Rj#SD%(r%RJ#(U%T6%Q4)P=#PP#P_%Rq%U.%S'(fZ'SC%Sn'(n%TF%)a'Sl'Rl)gB%fN%fa%fw'ft%g)'f[-ej(fX)ew%fP'S4%R=%?:#>R%Sk%RF'S=(R6(U4#S8'+I'T,'S+#S[%]3%@'(-U**''*M'T0'fb(W0)T:(f6,he)g%%SA'()#*6+#0-Sg'SY'gT%RM(Sn.S#-gc')['g0#09@Ph(RS#Qp'R'(T;%T4,Sq%XSIPp%PY%Qr%PK%Qh%R_'R6%Qf%Qv%Qn%QW'So%Q]%RZ%QL%Q?%SL%S^'SL%R3%PJ%SA#RF%R3%Pe'UK'QP#Q'%RC%S8%Ub(Rw%Qf%RC%Sp%Pr(R4#S'%R8'P2#P'#RT%U(%TT%S0%ON#fg#OI%SF%S?%fh'TC%S.%fi%T3'QL#Sb%Qo%Sp'T@'fH#R](S8%S2%R2'R^%Rk'T7%S=(OV%Rq(TP'Qd%fD#Rc%Q;%Pn%SJ%Tf'fV%SW'W4+Qq((C'Qt#'R%T2'S:%Ti'RK%fP%S/'em)f9'Qe#Qe'Qa#RV(fT'f9%SS'SX'hD%gJ#S/)SB)VU(TO%T'%TY#R?*-]'R*)VT+)c#.8*,M.,/=fF#RP/R@'QK%*0%Qw%Pe%Qe'Q:'Tq#R2)PU',=%D:(YC(Qa%U[%To(TA%R1%Sg%TC%Qv,US(QX%QJ(SM%QU'Pd-Wj'S^#T^'QP%Pr%Rg*Pd*Ph'P2'QR.P3.Te(R>+Q%(R+%S?(R''R2+R2'R9'Rw'R5,Qq'S?'R'%SJ%Qm'RA'QP#R2+RU2(0'T6'Rv((K**k((s'S4#(1%SE)S8'SD%W''(P'Pc%Q+'22'P.')%'@1%Su'f-'RP'R3%RY#+q)RB#R@%S:'@k%;r#-O*-K%RF')U'%s%UG%TO,Yo%1G,SR%'w(Oe%4.(T-#(6)(>'+A((1%fa'Si%*#('-(Qi((O%*w(*i((R'fe'f_+gD(fZ)Qt')G#T.%=W((:%?t(RR#9F%(q#?R')f#?#'8w(Qj'QT(*X(Pe).4'Qd(Qi(Pp'R7%'U*QO*S,+QX%TL+T'*Qd%>3%Ra(Q6(Q;'Q^'Qe)QC#@g'R3#fi)Rw%QQ%RD)AT'?%%.7'Q_%P_%Qh%@F%?2%=f'Pg'f1(ST(Qw%R3%Pe%(-%RP'SA%RX'SK'RM'TK%SY'QC%>##?6'=()=e'TL%(H%R^''N%;^%?7%=k%>;('L,=6%=O%>V%;n)?.%;T#;Q#>G%?#%?=%@v%;f#;9#@N%=+%>G%=^%;e#?N%>%%gZ%:^'Pf#>1%(I'.j%;t%>U#S>#(f%Rs(Pe#>(%;q%Qp#RO(>'%>j%=t%;M%(;%>k),[';Z%)i%RC(E>%D'%'Z#>H'Q;%Pe(Rv-Qe#*[%QR%QH%=f%;=#Q(#=r%+M%S'%Ra%)8'Sa%>O%>.%>-%>J#>Q':j(>c%+)%>i'()%>)#(F%>[%-v%Sr%)7'Q^#'@%+]%:k%VJ%Q4%>P%(5(?8'U6#(_'Sf%S^()O'T;%Sg%;3%(S'WZ'37%)W%TX'(t%Rn%'0%:l#>P%'1(QR#g@#(e'hU)ft%e^%fY%f]%f'#ec1gl'0o%?C%=f#>3%+-(1*(;u#Qu(TH(OW#eg#O=#>;%)A(/e%?g(RL).T%QI(;r%)D%T3%)1%(P#>L'())T6%Rr(fY#Pc(S/#Qd%Q3'QV(?P(g^'ed%Pr%)S'gK%Pe'QA#g/+QT'g:'f:%Qs%fQ%Qs'QL%Pk(gQ)Qw#f?%Q1%h/)Ph#Qs'QK#**%fV%R3+QE'QN'g0#e1(Ql%Pe'Rl'+f)Q['QZ%R4+Pq#R=(R4'R3'f:'h#%;*%QU'QU%g/%g^%Rb'g-#R(%f,'gC%g)'fw%QG%gE'f6(QF%>D#fU(Qt%fG#QL%gQ(R4%g>%Pf%)L%@3%gu%;*%;K#fe%gC%C.%fE#?h%Ba%>N%gK%:r#f@%Q[%=P#g+%Pg#gp%:u'fc%fV%g=%fu%DW%D_'Q='h#%;:#fG%Rr#hh%es%:L#fK%gI'Q=#gI%g''hM'Fr%EV%F5'iq%>E#Sp%fr%gO%Pe%g-%fY%Fb%fq%g;'fG#:J#fw%gt%e/#g)%E_%G.'QI#=U#g/%g^%fR%:W#;O%;V#h[%ft%:d#R?%:t#gM%>2%fo%:d%Q-#fA%j*(Op#f5%f_'>'%h1%g2%gZ%Pc%:o#gO%eL%i:'g3%g9'gG%hD#;j'fi'gT%fL'gA'hD%g3%;3#gO%RA%fw%g*%gP%gH'9o#g=%Pi#gP%gW%fq%iB%e+#fd%fd%:a#;1#>F%hk%g>%gC%P3#:J%-a%;%#;d%h6%g?#=-%h1'g;%hp%h.%eK#gL#;D%g7'g*%=%#*0%gA%h%%hP#;d%f]%:f#hD%gL%gl%RH%hw%gK%=7%'D#g+'i;'i(%fG#;i%gd(ig'g^#h5'gn'gk%)U(?a%=Y%@E%:k#=+%Si#U)%SX#T/'>]'@)';6#>p%C/(>U(>C#T),U3#@K%B=)V(-=c%As'>##;E%>R#+@'?+%;]%0K(;O(.4%?J)f'(g@/fd(fV%Pt(fG'fC'=u%?C%./%>B%?N#@4%Bp%)R''p'Sd%;2%>@%fi%Uv%(c'g%%>='Q4%fj%;=#>6(gg():%;p%>)%>/#f_(gi%=q%f=%?:%f])gF%i+'>]%gG'0*%@[#UW'=,%;9#>7#;9%g/'fb%+]#=(%eQ'@i%2Z'-I'>5(f]'g)'g3%;8(f>'))%fF)fn'g_%>1'g7#=u'>b'h;%>G%:g%;b%=h%h)%AP#>#%g5%>?(fL%>F%g5'>0#gV'>^'gu%;o#>M%;J(B*#g(%f1%=>#?l%fu%EJ%=?%gY%(?#=f%>N%D8%>l%h@%=?%F,%Eq%Cf%GP%B=%*a'='#?+%g.#>:%;]%gI%>/%gd%>4#e^'R3#gr'>G%fH#gU%;J#QM#?%%gs%QQ%gZ%Q='G)%H%%H%'Cp%D?%Af*fu%Q-%h#%;v%h'%=G#Pq%g7'gp%Db%Do%GN%CH';h#g)%g3%QB%BN%E)%gQ'Q'#gm%>')Qv#gV#='%Q@%gJ%fa%=D#hA%E>'hX#=v'g*%>*#=P%h;%er'g)%fb%=u#gv'=d#hD(>2#fh#h()=A%)m(gL'ga%=J%=2#*K%Qv%gh%=l#fs%gY%i2%QP%-n%>_%gS%?0%h5%QY%hM%-9%fm#;n%UF%eZ%fk#>T#fb%iH%Q''R7%;t#g]#QP%>B%h='h,',9%*%%=u(gY#S?#fi%h''TQ#:r%fi%hf',0%fc%fR'>Q,fT#=#%UH%gU'g))Rg#g^'*K',p%*K(TO%(1#>/'(f#>D#?'%)S%,D(g5%gK%hD)>,#fR#Qr%gV#=8%+.%g1%=-%ef%Qv%gJ%g2(:,'gD%Qt'QZ%>;%,Z)ge%g.%gG'>r#gA'>M%gZ'>a%h@'g2'g>%g@'g8'fk%>F%hS'gK)gg#g0(@)%fB#g8#>+'fV%gQ'hE%,N'>5'gO%g7%=?%B4%@t%hN'>+%h''h?'g[';V#h)%fl'hK%>V)gk%gd%gk'hm%fh(g1#>2%-_%=_%gS'gi%gI%>^%iK%T/%gg'gn%g>'+>%A-%h'%;h'gP%i8%*F%e7(h-%h-'iY'g^(hc'S4%gh'g@'h1'fw#i5%>g#A'%gk%g?%h0#>n'gR%iA'gi'gX%gm%gm%i=%>h#=-%fh'g-%gW%g=%>5%>I#g/%gX'gi%gP%gj%iX%=='hU'g3%g.%iX%g#'h2'-5%,8'gk%gY'>(%gk%g_#>2%DD%j8#:H%>B%h#";

export const DAYS = 3653;
export const LENGTH = 1600;
export const firstYear = 2016;

/** Drawn in this order, so the short daily runs sit in front of the long days out. */
export const kinds = [
  { name: "Trail runs", color: "#c97a48" },
  { name: "Everything else", color: "#7d858f" },
  { name: "Rides", color: "#5c86cc" },
  { name: "Runs", color: "#f1e2cf" },
] as const;

const start = (year: number) => (Date.UTC(year, 0, 1) - Date.UTC(firstYear, 0, 1)) / 864e5;

/** One entry per year: where it starts, and one path per kind. */
export const years = (() => {
  const out = Array.from({ length: 10 }, (_, i) => ({
    year: firstYear + i,
    day: start(firstYear + i),
    paths: kinds.map(() => ""),
  }));
  let day = 0;
  for (let i = 0; i < PACKED.length; i += 3) {
    const [gap, high, low] = [0, 1, 2].map((k) => ALPHABET.indexOf(PACKED[i + k]));
    day += gap;
    const value = high * 80 + low;
    const year = out.findLast((y) => y.day <= day)!;
    year.paths[Math.floor(value / LENGTH)] += `M${day} 0V-${Math.max(8, value % LENGTH)}`;
  }
  return out;
})();
