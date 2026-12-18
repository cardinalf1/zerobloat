from helpers import *
ADD={}; NEWSUB={}; XQ={}; XMUG={}
I=lambda t,n,h:interactive(t,n,h)
INS={
 ("laws-of-returns","production-function"):[(2,I("Short run vs long run: lock or unlock capital","prodfn",420))],
 ("laws-of-returns","tpp-app-mpp"):[(2,I("Drag along TPP: tangent slope = MPP, ray slope = APP","tppgeo",470))],
 ("cost-revenue","cost-concepts"):[(2,I("Accounting vs economic profit, private vs social cost","econprofit",470))],
 ("cost-revenue","lr-costs"):[(2,I("Pick the best plant for each output: build the LAC envelope","lac",420))],
 ("producers-equilibrium","meaning"):[(2,I("Marginal decision game: produce the next unit or stop?","marginal",470))],
 ("producers-equilibrium","trtc"):[(2,I("Find the biggest TR − TC gap (perfect and imperfect)","trtc",480))],
 ("market-forms","pc"):[(2,I("Raise your price: who loses all their buyers?","elastic",420))],
 ("market-forms","mono"):[(2,I("Be the monopolist: pick quantity, demand picks price","monopoly",440))],
 ("market-forms","monocomp"):[(2,I("Why monopolistic demand is elastic but not flat","elastic",420))],
 ("market-forms","oligo"):[(2,I("Price war simulator: you vs your rival","oligo",400))],
 ("pc-equilibrium","industry"):[(2,I("Try any price: watch excess demand/supply push it to equilibrium","pricedet",430))],
 ("pc-equilibrium","profits"):[(2,I("Profit box calculator: (AR − ATC) × Q","profitrect",420))],
 ("market-forms","compare"):[(0,I("Compare all 5 markets side by side, then play the guessing game","markets",470))],
 ("pc-equilibrium","lr"):[(2,I("Run the long run: firms enter/exit until P = min LAC","entry",440))],
}
