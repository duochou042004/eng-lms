# CI-scope shadow report (d2db003..origin/develop, generated 2026-12-09T12:39Z)

A regression check on real PRs, not proof: in shadow mode no heavy step was skipped; the fixtures and the T-M2.23 adversarial reviews
carry the proof. A wrong verdict is a fast-path the recomputation refutes; a disagreement is classifier vs merge-gate (or merge-gate vs
own) on one PR; a missed saving is a full verdict where a fast path was allowed (fail closed, listed only).

## Pull requests

| PR | merge | files | own | merge-gate | classifier (checks) | result |
|---|---|---|---|---|---|---|
| #159 | b488ec8 | 8 | text-only | text-only | fast-path (0 full, 5 fast-path) | ok |
| #167 | b5bc93f | 7 | text-only | text-only | fast-path (0 full, 5 fast-path) | ok |
| #168 | 1ff4f64 | 5 | text-only | text-only | fast-path (0 full, 5 fast-path) | ok |
| #169 | 6f284c4 | 4 | text-only | text-only | fast-path (0 full, 5 fast-path) | ok |
| #170 | c5772f0 | 5 | full | full | full (5 full, 0 fast-path) | ok |
| #171 | bcd148e | 1 | text-only | text-only | fast-path (0 full, 5 fast-path) | ok |
| #172 | 925d7d2 | 8 | text-only | text-only | fast-path (0 full, 5 fast-path) | ok |
| #173 | e253c59 | 4 | text-only | text-only | fast-path (0 full, 5 fast-path) | ok |
| #174 | b3cd6fd | 25 | full | full | full (5 full, 0 fast-path) | ok |
| #175 | 503eb44 | 9 | text-only | text-only | fast-path (0 full, 5 fast-path) | ok |
| #176 | f010cd8 | 4 | text-only | text-only | fast-path (0 full, 5 fast-path) | ok |
| #177 | 50f73c4 | 4 | text-only | text-only | fast-path (0 full, 5 fast-path) | ok |
| #178 | 90bbfe0 | 19 | full | full | full (5 full, 0 fast-path) | ok |
| #179 | 000c7a6 | 1 | text-only | text-only | fast-path (0 full, 5 fast-path) | ok |
| #180 | cdec7bb | 9 | text-only | text-only | fast-path (0 full, 5 fast-path) | ok |
| #160 | 3dd62ae | 3 | full | full | full (5 full, 0 fast-path) | ok |
| #161 | b2046ce | 2 | full | full | full (5 full, 0 fast-path) | ok |
| #162 | 87c3399 | 2 | full | full | full (5 full, 0 fast-path) | ok |
| #163 | 1b10013 | 2 | full | full | full (5 full, 0 fast-path) | ok |
| #164 | a3e563a | 2 | full | full | full (5 full, 0 fast-path) | ok |
| #166 | 1be3e45 | 2 | full | full | full (5 full, 0 fast-path) | ok |
| #181 | 648ea0f | 4 | text-only | text-only | fast-path (0 full, 5 fast-path) | ok |
| #182 | e3ce22c | 41 | full | full | full (5 full, 0 fast-path) | ok |
| #183 | f6ba376 | 1 | text-only | text-only | fast-path (0 full, 5 fast-path) | ok |
| #184 | 9264956 | 10 | text-only | text-only | fast-path (0 full, 5 fast-path) | ok |
| #185 | 3894451 | 4 | text-only | text-only | fast-path (0 full, 5 fast-path) | ok |
| #186 | e6fecac | 4 | text-only | text-only | fast-path (0 full, 5 fast-path) | ok |
| #187 | a1bcf12 | 37 | full | full | full (5 full, 0 fast-path) | ok |
| #188 | bda1715 | 9 | text-only | text-only | fast-path (0 full, 5 fast-path) | ok |
| #189 | 6ccd792 | 7 | text-only | text-only | fast-path (0 full, 5 fast-path) | ok |
| #190 | 1d6ace4 | 16 | full | full | full (5 full, 0 fast-path) | ok |
| #191 | 141c763 | 1 | text-only | text-only | fast-path (0 full, 5 fast-path) | ok |
| #192 | 5da7c89 | 9 | text-only | text-only | fast-path (0 full, 5 fast-path) | ok |
| #193 | 357c4c4 | 7 | text-only | text-only | fast-path (0 full, 5 fast-path) | ok |
| #194 | 3dc7f77 | 5 | text-only | text-only | fast-path (0 full, 5 fast-path) | ok |
| #195 | 6822841 | 23 | full | full | full (5 full, 0 fast-path) | ok |
| #196 | ea365bb | 9 | text-only | text-only | fast-path (0 full, 5 fast-path) | ok |
| #197 | 4bdec97 | 4 | text-only | text-only | fast-path (0 full, 5 fast-path) | ok |
| #198 | c4c4d7a | 4 | text-only | text-only | fast-path (0 full, 5 fast-path) | ok |
| #199 | 000640e | 14 | full | full | full (5 full, 0 fast-path) | ok |
| #200 | 594cc92 | 1 | text-only | text-only | fast-path (0 full, 5 fast-path) | ok |
| #201 | 0f49822 | 9 | text-only | text-only | fast-path (0 full, 5 fast-path) | ok |
| #205 | b9819f5 | 2 | full | full | full (5 full, 0 fast-path) | ok |
| #202 | 2ad5aad | 2 | full | full | full (5 full, 0 fast-path) | ok |
| #206 | 6432d6a | 2 | full | full | full (5 full, 0 fast-path) | ok |
| #210 | 028fa59 | 3 | text-only | text-only | fast-path (0 full, 5 fast-path) | ok |
| #211 | 6cca511 | 10 | full | full | full (5 full, 0 fast-path) | ok |
| #212 | fb425e7 | 1 | text-only | text-only | fast-path (0 full, 5 fast-path) | ok |
| #213 | e187dd3 | 9 | text-only | text-only | fast-path (0 full, 5 fast-path) | ok |
| #214 | 38fa45d | 4 | text-only | text-only | fast-path (0 full, 5 fast-path) | ok |
| #215 | edaa7bb | 14 | full | full | full (5 full, 0 fast-path) | ok |
| #216 | 22ceb1e | 1 | text-only | text-only | fast-path (0 full, 5 fast-path) | ok |
| #217 | d41926a | 8 | text-only | text-only | fast-path (0 full, 5 fast-path) | ok |
| #218 | 8c7691c | 3 | text-only | text-only | fast-path (0 full, 5 fast-path) | ok |
| #219 | c5ae729 | 13 | full | full | full (5 full, 0 fast-path) | ok |
| #220 | 8353ea1 | 10 | text-only | text-only | fast-path (0 full, 5 fast-path) | ok |
| #221 | c92928f | 7 | text-only | text-only | fast-path (0 full, 5 fast-path) | ok |
| #222 | 160df23 | 72 | full | full | full (5 full, 0 fast-path) | ok |
| #223 | f5974bb | 1 | text-only | text-only | fast-path (0 full, 5 fast-path) | ok |
| #224 | 6651360 | 9 | text-only | text-only | fast-path (0 full, 5 fast-path) | ok |
| #225 | 2960919 | 4 | text-only | text-only | fast-path (0 full, 5 fast-path) | ok |
| #226 | 1e9d0e8 | 4 | text-only | text-only | fast-path (0 full, 5 fast-path) | ok |
| #207 | 4c070ca | 2 | full | full | full (5 full, 0 fast-path) | ok |
| #208 | ed5dd62 | 2 | full | full | full (5 full, 0 fast-path) | ok |
| #227 | 9ad116b | 55 | full | full | full (5 full, 0 fast-path) | ok |
| #228 | 100e114 | 1 | text-only | text-only | fast-path (0 full, 5 fast-path) | ok |
| #229 | a915817 | 9 | text-only | text-only | fast-path (0 full, 5 fast-path) | ok |
| #230 | a84c753 | 4 | text-only | text-only | fast-path (0 full, 5 fast-path) | ok |
| #231 | a43b17b | 48 | full | full | full (5 full, 0 fast-path) | ok |
| #232 | 7273fd7 | 1 | text-only | text-only | fast-path (0 full, 5 fast-path) | ok |
| #233 | 0a00361 | 8 | text-only | text-only | fast-path (0 full, 5 fast-path) | ok |
| #234 | 68d870f | 4 | text-only | text-only | fast-path (0 full, 5 fast-path) | ok |
| #235 | 1f8dd90 | 34 | full | full | full (5 full, 0 fast-path) | ok |
| #236 | b50cf78 | 1 | text-only | text-only | fast-path (0 full, 5 fast-path) | ok |
| #237 | d626462 | 9 | text-only | text-only | fast-path (0 full, 5 fast-path) | ok |
| #238 | 58f3220 | 7 | text-only | text-only | fast-path (0 full, 5 fast-path) | ok |
| #239 | b79f986 | 13 | full | full | full (5 full, 0 fast-path) | ok |
| #240 | 63a2d54 | 58 | full | full | full (5 full, 0 fast-path) | ok |
| #241 | c90149e | 8 | full | full | full (5 full, 0 fast-path) | ok |
| #242 | 26b8c5d | 14 | text-only | text-only | fast-path (0 full, 5 fast-path) | ok |
| #243 | f4180b6 | 4 | text-only | text-only | fast-path (0 full, 5 fast-path) | ok |
| #244 | 995b294 | 4 | full | full | full (5 full, 0 fast-path) | ok |
| #245 | f4a700d | 1 | full | full | full (5 full, 0 fast-path) | ok |
| #249 | 635b7bf | 2 | full | full | full (5 full, 0 fast-path) | ok |
| #250 | 97031c6 | 2 | full | full | full (5 full, 0 fast-path) | ok |
| #251 | 350cc38 | 2 | full | full | full (5 full, 0 fast-path) | ok |
| #252 | 7f1a3aa | 2 | full | full | full (5 full, 0 fast-path) | ok |
| #256 | 3968f41 | 2 | full | full | full (5 full, 0 fast-path) | ok |
| #259 | a081791 | 2 | full | full | full (5 full, 0 fast-path) | ok |
| #260 | cbee49d | 2 | full | full | full (5 full, 0 fast-path) | ok |
| #261 | d863f98 | 2 | full | full | full (5 full, 0 fast-path) | ok |
| #263 | fff9e93 | 6 | text-only | text-only | fast-path (0 full, 5 fast-path) | ok |

## Push runs on develop (per heavy workflow: verdict, b1, b2)

| merge | PR | common facts | workflows |
|---|---|---|---|
| b488ec8 | #159 | ok | backend:fast-path(b1=0,b2=1) container:fast-path(b1=0,b2=1) contract-drift:fast-path(b1=0,b2=1) e2e-smoke:fast-path(b1=0,b2=1) web:fast-path(b1=0,b2=1) |
| b5bc93f | #167 | ok | backend:fast-path(b1=0,b2=1) container:fast-path(b1=0,b2=1) contract-drift:fast-path(b1=0,b2=1) e2e-smoke:fast-path(b1=0,b2=1) web:fast-path(b1=0,b2=1) |
| 1ff4f64 | #168 | ok | backend:fast-path(b1=0,b2=1) container:fast-path(b1=0,b2=1) contract-drift:fast-path(b1=0,b2=1) e2e-smoke:fast-path(b1=0,b2=1) web:fast-path(b1=0,b2=1) |
| 6f284c4 | #169 | ok | backend:fast-path(b1=0,b2=1) container:fast-path(b1=0,b2=1) contract-drift:fast-path(b1=0,b2=1) e2e-smoke:fast-path(b1=0,b2=1) web:fast-path(b1=0,b2=1) |
| c5772f0 | #170 | ok | backend:fast-path(b1=1,b2=0) container:fast-path(b1=1,b2=0) contract-drift:fast-path(b1=1,b2=0) e2e-smoke:fast-path(b1=1,b2=0) web:fast-path(b1=1,b2=0) |
| bcd148e | #171 | ok | backend:fast-path(b1=0,b2=1) container:fast-path(b1=0,b2=1) contract-drift:fast-path(b1=0,b2=1) e2e-smoke:fast-path(b1=0,b2=1) web:fast-path(b1=0,b2=1) |
| 925d7d2 | #172 | ok | backend:fast-path(b1=0,b2=1) container:fast-path(b1=0,b2=1) contract-drift:fast-path(b1=0,b2=1) e2e-smoke:fast-path(b1=0,b2=1) web:fast-path(b1=0,b2=1) |
| e253c59 | #173 | ok | backend:fast-path(b1=0,b2=1) container:fast-path(b1=0,b2=1) contract-drift:fast-path(b1=0,b2=1) e2e-smoke:fast-path(b1=0,b2=1) web:fast-path(b1=0,b2=1) |
| b3cd6fd | #174 | ok | backend:fast-path(b1=1,b2=0) container:fast-path(b1=1,b2=0) contract-drift:fast-path(b1=1,b2=0) e2e-smoke:fast-path(b1=1,b2=0) web:fast-path(b1=1,b2=0) |
| 503eb44 | #175 | ok | backend:fast-path(b1=0,b2=1) container:fast-path(b1=0,b2=1) contract-drift:fast-path(b1=0,b2=1) e2e-smoke:fast-path(b1=0,b2=1) web:fast-path(b1=0,b2=1) |
| f010cd8 | #176 | ok | backend:fast-path(b1=0,b2=1) container:fast-path(b1=0,b2=1) contract-drift:fast-path(b1=0,b2=1) e2e-smoke:fast-path(b1=0,b2=1) web:fast-path(b1=0,b2=1) |
| 50f73c4 | #177 | ok | backend:fast-path(b1=0,b2=1) container:fast-path(b1=0,b2=1) contract-drift:fast-path(b1=0,b2=1) e2e-smoke:fast-path(b1=0,b2=1) web:fast-path(b1=0,b2=1) |
| 90bbfe0 | #178 | ok | backend:fast-path(b1=1,b2=0) container:fast-path(b1=1,b2=0) contract-drift:fast-path(b1=1,b2=0) e2e-smoke:fast-path(b1=1,b2=0) web:fast-path(b1=1,b2=0) |
| 000c7a6 | #179 | ok | backend:fast-path(b1=0,b2=1) container:fast-path(b1=0,b2=1) contract-drift:fast-path(b1=0,b2=1) e2e-smoke:fast-path(b1=0,b2=1) web:fast-path(b1=0,b2=1) |
| cdec7bb | #180 | ok | backend:fast-path(b1=0,b2=1) container:fast-path(b1=0,b2=1) contract-drift:fast-path(b1=0,b2=1) e2e-smoke:fast-path(b1=0,b2=1) web:fast-path(b1=0,b2=1) |
| 3dd62ae | #160 |  tree-differs head-behind | backend:full(b1=1,b2=0) container:full(b1=1,b2=0) contract-drift:full(b1=1,b2=0) e2e-smoke:full(b1=1,b2=0) web:full(b1=1,b2=0) |
| b2046ce | #161 |  tree-differs head-behind | backend:full(b1=1,b2=0) container:full(b1=1,b2=0) contract-drift:full(b1=1,b2=0) e2e-smoke:full(b1=1,b2=0) web:full(b1=1,b2=0) |
| 87c3399 | #162 |  tree-differs head-behind | backend:full(b1=1,b2=0) container:full(b1=1,b2=0) contract-drift:full(b1=1,b2=0) e2e-smoke:full(b1=1,b2=0) web:full(b1=1,b2=0) |
| 1b10013 | #163 |  tree-differs head-behind | backend:full(b1=1,b2=0) container:full(b1=1,b2=0) contract-drift:full(b1=1,b2=0) e2e-smoke:full(b1=1,b2=0) web:full(b1=1,b2=0) |
| a3e563a | #164 | ok | backend:fast-path(b1=1,b2=0) container:fast-path(b1=1,b2=0) contract-drift:fast-path(b1=1,b2=0) e2e-smoke:fast-path(b1=1,b2=0) web:fast-path(b1=1,b2=0) |
| 1be3e45 | #166 | ok | backend:fast-path(b1=1,b2=0) container:fast-path(b1=1,b2=0) contract-drift:fast-path(b1=1,b2=0) e2e-smoke:fast-path(b1=1,b2=0) web:fast-path(b1=1,b2=0) |
| 648ea0f | #181 | ok | backend:fast-path(b1=0,b2=1) container:fast-path(b1=0,b2=1) contract-drift:fast-path(b1=0,b2=1) e2e-smoke:fast-path(b1=0,b2=1) web:fast-path(b1=0,b2=1) |
| e3ce22c | #182 | ok | backend:fast-path(b1=1,b2=0) container:fast-path(b1=1,b2=0) contract-drift:fast-path(b1=1,b2=0) e2e-smoke:fast-path(b1=1,b2=0) web:fast-path(b1=1,b2=0) |
| f6ba376 | #183 | ok | backend:fast-path(b1=0,b2=1) container:fast-path(b1=0,b2=1) contract-drift:fast-path(b1=0,b2=1) e2e-smoke:fast-path(b1=0,b2=1) web:fast-path(b1=0,b2=1) |
| 9264956 | #184 | ok | backend:fast-path(b1=0,b2=1) container:fast-path(b1=0,b2=1) contract-drift:fast-path(b1=0,b2=1) e2e-smoke:fast-path(b1=0,b2=1) web:fast-path(b1=0,b2=1) |
| 3894451 | #185 | ok | backend:fast-path(b1=0,b2=1) container:fast-path(b1=0,b2=1) contract-drift:fast-path(b1=0,b2=1) e2e-smoke:fast-path(b1=0,b2=1) web:fast-path(b1=0,b2=1) |
| e6fecac | #186 | ok | backend:fast-path(b1=0,b2=1) container:fast-path(b1=0,b2=1) contract-drift:fast-path(b1=0,b2=1) e2e-smoke:fast-path(b1=0,b2=1) web:fast-path(b1=0,b2=1) |
| a1bcf12 | #187 | ok | backend:fast-path(b1=1,b2=0) container:fast-path(b1=1,b2=0) contract-drift:fast-path(b1=1,b2=0) e2e-smoke:fast-path(b1=1,b2=0) web:fast-path(b1=1,b2=0) |
| bda1715 | #188 | ok | backend:fast-path(b1=0,b2=1) container:fast-path(b1=0,b2=1) contract-drift:fast-path(b1=0,b2=1) e2e-smoke:full(b1=0,b2=0) web:fast-path(b1=0,b2=1) |
| 6ccd792 | #189 | ok | backend:fast-path(b1=0,b2=1) container:fast-path(b1=0,b2=1) contract-drift:fast-path(b1=0,b2=1) e2e-smoke:fast-path(b1=0,b2=1) web:fast-path(b1=0,b2=1) |
| 1d6ace4 | #190 | ok | backend:fast-path(b1=1,b2=0) container:fast-path(b1=1,b2=0) contract-drift:fast-path(b1=1,b2=0) e2e-smoke:fast-path(b1=1,b2=0) web:fast-path(b1=1,b2=0) |
| 141c763 | #191 | ok | backend:fast-path(b1=0,b2=1) container:fast-path(b1=0,b2=1) contract-drift:fast-path(b1=0,b2=1) e2e-smoke:full(b1=0,b2=1)missed-saving web:fast-path(b1=0,b2=1) |
| 5da7c89 | #192 | ok | backend:fast-path(b1=0,b2=1) container:fast-path(b1=0,b2=1) contract-drift:fast-path(b1=0,b2=1) e2e-smoke:full(b1=0,b2=0) web:fast-path(b1=0,b2=1) |
| 357c4c4 | #193 | ok | backend:fast-path(b1=0,b2=1) container:fast-path(b1=0,b2=1) contract-drift:fast-path(b1=0,b2=1) e2e-smoke:fast-path(b1=0,b2=1) web:fast-path(b1=0,b2=1) |
| 3dc7f77 | #194 | ok | backend:fast-path(b1=0,b2=1) container:fast-path(b1=0,b2=1) contract-drift:fast-path(b1=0,b2=1) e2e-smoke:fast-path(b1=0,b2=1) web:fast-path(b1=0,b2=1) |
| 6822841 | #195 | ok | backend:fast-path(b1=1,b2=0) container:fast-path(b1=1,b2=0) contract-drift:fast-path(b1=1,b2=0) e2e-smoke:fast-path(b1=1,b2=0) web:fast-path(b1=1,b2=0) |
| ea365bb | #196 | ok | backend:fast-path(b1=0,b2=1) container:fast-path(b1=0,b2=1) contract-drift:fast-path(b1=0,b2=1) e2e-smoke:fast-path(b1=0,b2=1) web:fast-path(b1=0,b2=1) |
| 4bdec97 | #197 | ok | backend:full(b1=0,b2=0) container:fast-path(b1=0,b2=1) contract-drift:fast-path(b1=0,b2=1) e2e-smoke:fast-path(b1=0,b2=1) web:fast-path(b1=0,b2=1) |
| c4c4d7a | #198 | ok | backend:fast-path(b1=0,b2=1) container:fast-path(b1=0,b2=1) contract-drift:fast-path(b1=0,b2=1) e2e-smoke:fast-path(b1=0,b2=1) web:fast-path(b1=0,b2=1) |
| 000640e | #199 | ok | backend:fast-path(b1=1,b2=0) container:fast-path(b1=1,b2=0) contract-drift:fast-path(b1=1,b2=0) e2e-smoke:fast-path(b1=1,b2=0) web:fast-path(b1=1,b2=0) |
| 594cc92 | #200 | ok | backend:fast-path(b1=0,b2=1) container:fast-path(b1=0,b2=1) contract-drift:fast-path(b1=0,b2=1) e2e-smoke:fast-path(b1=0,b2=1) web:fast-path(b1=0,b2=1) |
| 0f49822 | #201 | ok | backend:fast-path(b1=0,b2=1) container:full(b1=0,b2=0) contract-drift:fast-path(b1=0,b2=1) e2e-smoke:fast-path(b1=0,b2=1) web:fast-path(b1=0,b2=1) |
| b9819f5 | #205 | ok | backend:fast-path(b1=1,b2=0) container:fast-path(b1=1,b2=0) contract-drift:fast-path(b1=1,b2=0) e2e-smoke:fast-path(b1=1,b2=0) web:fast-path(b1=1,b2=0) |
| 2ad5aad | #202 |  tree-differs head-behind | backend:full(b1=1,b2=0) container:full(b1=1,b2=0) contract-drift:full(b1=1,b2=0) e2e-smoke:full(b1=1,b2=0) web:full(b1=1,b2=0) |
| 6432d6a | #206 |  tree-differs head-behind | backend:full(b1=1,b2=0) container:full(b1=1,b2=0) contract-drift:full(b1=1,b2=0) e2e-smoke:full(b1=1,b2=0) web:full(b1=1,b2=0) |
| 028fa59 | #210 | ok | backend:fast-path(b1=0,b2=1) container:fast-path(b1=0,b2=1) contract-drift:fast-path(b1=0,b2=1) e2e-smoke:fast-path(b1=0,b2=1) web:fast-path(b1=0,b2=1) |
| 6cca511 | #211 | ok | backend:fast-path(b1=1,b2=0) container:fast-path(b1=1,b2=0) contract-drift:fast-path(b1=1,b2=0) e2e-smoke:fast-path(b1=1,b2=0) web:fast-path(b1=1,b2=0) |
| fb425e7 | #212 | ok | backend:fast-path(b1=0,b2=1) container:fast-path(b1=0,b2=1) contract-drift:fast-path(b1=0,b2=1) e2e-smoke:fast-path(b1=0,b2=1) web:fast-path(b1=0,b2=1) |
| e187dd3 | #213 | ok | backend:fast-path(b1=0,b2=1) container:fast-path(b1=0,b2=1) contract-drift:fast-path(b1=0,b2=1) e2e-smoke:fast-path(b1=0,b2=1) web:fast-path(b1=0,b2=1) |
| 38fa45d | #214 | ok | backend:fast-path(b1=0,b2=1) container:fast-path(b1=0,b2=1) contract-drift:fast-path(b1=0,b2=1) e2e-smoke:full(b1=0,b2=0) web:fast-path(b1=0,b2=1) |
| edaa7bb | #215 | ok | backend:fast-path(b1=1,b2=0) container:fast-path(b1=1,b2=0) contract-drift:fast-path(b1=1,b2=0) e2e-smoke:fast-path(b1=1,b2=0) web:fast-path(b1=1,b2=0) |
| 22ceb1e | #216 | ok | backend:full(b1=0,b2=0) container:fast-path(b1=0,b2=1) contract-drift:fast-path(b1=0,b2=1) e2e-smoke:fast-path(b1=0,b2=1) web:fast-path(b1=0,b2=1) |
| d41926a | #217 | ok | backend:fast-path(b1=0,b2=1) container:fast-path(b1=0,b2=1) contract-drift:fast-path(b1=0,b2=1) e2e-smoke:fast-path(b1=0,b2=1) web:fast-path(b1=0,b2=1) |
| 8c7691c | #218 | ok | backend:fast-path(b1=0,b2=1) container:fast-path(b1=0,b2=1) contract-drift:fast-path(b1=0,b2=1) e2e-smoke:fast-path(b1=0,b2=1) web:fast-path(b1=0,b2=1) |
| c5ae729 | #219 | ok | backend:fast-path(b1=1,b2=0) container:fast-path(b1=1,b2=0) contract-drift:fast-path(b1=1,b2=0) e2e-smoke:fast-path(b1=1,b2=0) web:fast-path(b1=1,b2=0) |
| 8353ea1 | #220 | ok | backend:fast-path(b1=0,b2=1) container:fast-path(b1=0,b2=1) contract-drift:fast-path(b1=0,b2=1) e2e-smoke:fast-path(b1=0,b2=1) web:fast-path(b1=0,b2=1) |
| c92928f | #221 | ok | backend:fast-path(b1=0,b2=1) container:fast-path(b1=0,b2=1) contract-drift:fast-path(b1=0,b2=1) e2e-smoke:fast-path(b1=0,b2=1) web:fast-path(b1=0,b2=1) |
| 160df23 | #222 | ok | backend:fast-path(b1=1,b2=0) container:fast-path(b1=1,b2=0) contract-drift:fast-path(b1=1,b2=0) e2e-smoke:fast-path(b1=1,b2=0) web:fast-path(b1=1,b2=0) |
| f5974bb | #223 | ok | backend:fast-path(b1=0,b2=1) container:fast-path(b1=0,b2=1) contract-drift:fast-path(b1=0,b2=1) e2e-smoke:fast-path(b1=0,b2=1) web:fast-path(b1=0,b2=1) |
| 6651360 | #224 | ok | backend:fast-path(b1=0,b2=1) container:fast-path(b1=0,b2=1) contract-drift:fast-path(b1=0,b2=1) e2e-smoke:fast-path(b1=0,b2=1) web:fast-path(b1=0,b2=1) |
| 2960919 | #225 | ok | backend:fast-path(b1=0,b2=1) container:fast-path(b1=0,b2=1) contract-drift:fast-path(b1=0,b2=1) e2e-smoke:fast-path(b1=0,b2=1) web:fast-path(b1=0,b2=1) |
| 1e9d0e8 | #226 | ok | backend:fast-path(b1=0,b2=1) container:fast-path(b1=0,b2=1) contract-drift:fast-path(b1=0,b2=1) e2e-smoke:fast-path(b1=0,b2=1) web:fast-path(b1=0,b2=1) |
| 4c070ca | #207 |  tree-differs head-behind | backend:full(b1=1,b2=0) container:full(b1=1,b2=0) contract-drift:full(b1=1,b2=0) e2e-smoke:full(b1=1,b2=0) web:full(b1=1,b2=0) |
| ed5dd62 | #208 | ok | backend:fast-path(b1=1,b2=0) container:fast-path(b1=1,b2=0) contract-drift:fast-path(b1=1,b2=0) e2e-smoke:fast-path(b1=1,b2=0) web:fast-path(b1=1,b2=0) |
| 9ad116b | #227 | ok | backend:fast-path(b1=1,b2=0) container:fast-path(b1=1,b2=0) contract-drift:fast-path(b1=1,b2=0) e2e-smoke:fast-path(b1=1,b2=0) web:fast-path(b1=1,b2=0) |
| 100e114 | #228 | ok | backend:fast-path(b1=0,b2=1) container:fast-path(b1=0,b2=1) contract-drift:fast-path(b1=0,b2=1) e2e-smoke:fast-path(b1=0,b2=1) web:fast-path(b1=0,b2=1) |
| a915817 | #229 | ok | backend:fast-path(b1=0,b2=1) container:fast-path(b1=0,b2=1) contract-drift:fast-path(b1=0,b2=1) e2e-smoke:fast-path(b1=0,b2=1) web:full(b1=0,b2=0) |
| a84c753 | #230 | ok | backend:fast-path(b1=0,b2=1) container:fast-path(b1=0,b2=1) contract-drift:fast-path(b1=0,b2=1) e2e-smoke:fast-path(b1=0,b2=1) web:fast-path(b1=0,b2=1) |
| a43b17b | #231 | ok | backend:fast-path(b1=1,b2=0) container:fast-path(b1=1,b2=0) contract-drift:fast-path(b1=1,b2=0) e2e-smoke:fast-path(b1=1,b2=0) web:fast-path(b1=1,b2=0) |
| 7273fd7 | #232 | ok | backend:fast-path(b1=0,b2=1) container:full(b1=0,b2=0) contract-drift:fast-path(b1=0,b2=1) e2e-smoke:fast-path(b1=0,b2=1) web:fast-path(b1=0,b2=1) |
| 0a00361 | #233 | ok | backend:fast-path(b1=0,b2=1) container:fast-path(b1=0,b2=1) contract-drift:fast-path(b1=0,b2=1) e2e-smoke:fast-path(b1=0,b2=1) web:fast-path(b1=0,b2=1) |
| 68d870f | #234 | ok | backend:fast-path(b1=0,b2=1) container:fast-path(b1=0,b2=1) contract-drift:fast-path(b1=0,b2=1) e2e-smoke:fast-path(b1=0,b2=1) web:fast-path(b1=0,b2=1) |
| 1f8dd90 | #235 | ok | backend:fast-path(b1=1,b2=0) container:fast-path(b1=1,b2=0) contract-drift:fast-path(b1=1,b2=0) e2e-smoke:fast-path(b1=1,b2=0) web:fast-path(b1=1,b2=0) |
| b50cf78 | #236 | ok | backend:fast-path(b1=0,b2=1) container:fast-path(b1=0,b2=1) contract-drift:fast-path(b1=0,b2=1) e2e-smoke:fast-path(b1=0,b2=1) web:fast-path(b1=0,b2=1) |
| d626462 | #237 | ok | backend:fast-path(b1=0,b2=1) container:fast-path(b1=0,b2=1) contract-drift:fast-path(b1=0,b2=1) e2e-smoke:fast-path(b1=0,b2=1) web:fast-path(b1=0,b2=1) |
| 58f3220 | #238 | ok | backend:fast-path(b1=0,b2=1) container:fast-path(b1=0,b2=1) contract-drift:fast-path(b1=0,b2=1) e2e-smoke:fast-path(b1=0,b2=1) web:fast-path(b1=0,b2=1) |
| b79f986 | #239 | ok | backend:fast-path(b1=1,b2=0) container:fast-path(b1=1,b2=0) contract-drift:fast-path(b1=1,b2=0) e2e-smoke:fast-path(b1=1,b2=0) web:fast-path(b1=1,b2=0) |
| 63a2d54 | #240 | ok | backend:fast-path(b1=1,b2=0) container:fast-path(b1=1,b2=0) contract-drift:fast-path(b1=1,b2=0) e2e-smoke:fast-path(b1=1,b2=0) web:fast-path(b1=1,b2=0) |
| c90149e | #241 | ok | backend:fast-path(b1=1,b2=0) container:fast-path(b1=1,b2=0) contract-drift:fast-path(b1=1,b2=0) e2e-smoke:fast-path(b1=1,b2=0) web:fast-path(b1=1,b2=0) |
| 26b8c5d | #242 | ok | backend:fast-path(b1=0,b2=1) container:fast-path(b1=0,b2=1) contract-drift:fast-path(b1=0,b2=1) e2e-smoke:full(b1=0,b2=0) web:fast-path(b1=0,b2=1) |
| f4180b6 | #243 | ok | backend:fast-path(b1=0,b2=1) container:fast-path(b1=0,b2=1) contract-drift:fast-path(b1=0,b2=1) e2e-smoke:full(b1=0,b2=0) web:fast-path(b1=0,b2=1) |
| 995b294 | #244 | ok | backend:fast-path(b1=1,b2=0) container:fast-path(b1=1,b2=0) contract-drift:fast-path(b1=1,b2=0) e2e-smoke:fast-path(b1=1,b2=0) web:fast-path(b1=1,b2=0) |
| f4a700d | #245 |  tree-differs head-behind | backend:full(b1=1,b2=0) container:full(b1=1,b2=0) contract-drift:full(b1=1,b2=0) e2e-smoke:full(b1=1,b2=0) web:full(b1=1,b2=0) |
| 635b7bf | #249 |  tree-differs head-behind | backend:full(b1=1,b2=0) container:full(b1=1,b2=0) contract-drift:full(b1=1,b2=0) e2e-smoke:full(b1=1,b2=0) web:full(b1=1,b2=0) |
| 97031c6 | #250 |  tree-differs head-behind | backend:full(b1=1,b2=0) container:full(b1=1,b2=0) contract-drift:full(b1=1,b2=0) e2e-smoke:full(b1=1,b2=0) web:full(b1=1,b2=0) |
| 350cc38 | #251 |  tree-differs head-behind | backend:full(b1=1,b2=0) container:full(b1=1,b2=0) contract-drift:full(b1=1,b2=0) e2e-smoke:full(b1=1,b2=0) web:full(b1=1,b2=0) |
| 7f1a3aa | #252 |  tree-differs head-behind | backend:full(b1=1,b2=0) container:full(b1=1,b2=0) contract-drift:full(b1=1,b2=0) e2e-smoke:full(b1=1,b2=0) web:full(b1=1,b2=0) |
| 3968f41 | #256 | ok | backend:fast-path(b1=1,b2=0) container:fast-path(b1=1,b2=0) contract-drift:fast-path(b1=1,b2=0) e2e-smoke:fast-path(b1=1,b2=0) web:fast-path(b1=1,b2=0) |
| a081791 | #259 |  tree-differs head-behind | backend:full(b1=1,b2=0) container:full(b1=1,b2=0) contract-drift:full(b1=1,b2=0) e2e-smoke:full(b1=1,b2=0) web:full(b1=1,b2=0) |
| cbee49d | #260 | ok | backend:fast-path(b1=1,b2=0) container:fast-path(b1=1,b2=0) contract-drift:fast-path(b1=1,b2=0) e2e-smoke:fast-path(b1=1,b2=0) web:fast-path(b1=1,b2=0) |
| d863f98 | #261 |  tree-differs head-behind | backend:full(b1=1,b2=0) container:full(b1=1,b2=0) contract-drift:full(b1=1,b2=0) e2e-smoke:full(b1=1,b2=0) web:full(b1=1,b2=0) |
| fff9e93 | #263 | ok | backend:fast-path(b1=0,b2=1) container:fast-path(b1=0,b2=1) contract-drift:fast-path(b1=0,b2=1) e2e-smoke:fast-path(b1=0,b2=1) web:fast-path(b1=0,b2=1) |

## Totals

Missed savings: push 141c763 e2e-smoke
Projected minutes saved (time after the scope step in fast-path jobs): PRs 1261, pushes 1802
TOTALS: prs=92 prs_readable=92 pr_fast_path=53 pushes=92 push_fast_path=379 wrong=0 disagree=0 missed=1
