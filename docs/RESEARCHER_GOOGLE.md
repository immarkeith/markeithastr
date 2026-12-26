# Researcher Google

December 25, 2026 — Owner requirements. Each point starts with an exact excerpt from the owner's supplied transcript, followed by an explanation. No assistant-proposed requirements are included.

## 1. API inventory

> Mainly- the main question is what APIs do I need and have ?

> So I need to know what API keys we have right now

> limitations, and then what are some more possible API keys that we need , if any ,that we already don't have .And then with those that we will add ,I want to know those uh limitations too

Explanation: Identify existing API keys, their limitations, and any additional APIs needed, including their limitations. The actual inventory and limits still need confirmation.

## 2. Establish the schedule

> the main goal is to figure out what I want the schedule to actually look like .Um ,instead of keep changing it after if I keep coming up with different ideas .

Explanation: Use the API inventory and limitations to determine a stable operating schedule.

## 3. Shared researcher layer

> the shared researcher layer is part of it ,but like ,that's only one aspect of the question

Explanation: Shared information across researchers is part of the design, but the API inventory and schedule are also required.

## 4. Sports stock information

> I want the sports researcher ,to pull stocks for all the sto- I mean uh uh um ,pull information for all the stocks .So like news

> ,and um ,um ,uh ,I don't know any other type of APIs ,but just to see if anything is going on with those stocks

Explanation: Gather news and other relevant information for every stock monitored by Sports to identify developments.

## 5. Fixed-list researchers

> for sports, BYOB and Consumer and Entertainment ,thosethose pretty much have they have set list of stocks that they look at

> So because they have a set list ,I feel like we can just go ahead and monitor those stocks completely ,as much as possible .

Explanation: Sports, BYOB, and Consumer & Entertainment should comprehensively monitor their respective stock lists as much as possible.

## 6. Popular researcher

> Um ,and then with the Popular ,since it don't really have a set list and it's just based off of the trends or whatever, I want the Popular to almost have like a scale

> a stock has to rank this high in order for me to do a complete check. And my complete check would be the news API and all of those other APIs .

Explanation: Popular uses a ranking scale to determine which trending stocks qualify for comprehensive API checks. The actual threshold was not specified.

## 7. Sports scores and stock associations

> sports ,I want it to check uh scores and stuff like that ,and kind of differentiate it with uh the team associated stock .

Explanation: Sports should check scores and related information and distinguish the stocks associated with the relevant teams.

## 8. Sports information across departments

> for all of 'em ,if they are sports related ,I want them to look for in like sports API and the news API for specific

> ,um even if it's not necessarily a sports researcher .

Explanation: Any researcher monitoring a sports-related stock should check relevant sports and news APIs, not just the Sports department.

## 9. Daily and weekly news review

> what if it does both ?So what if daily it does a check or whatever

> So what if Saturday ,it almost does like a look back and say, 'Okay, this all happened this week .So let me check and see ,like ,if there's any updates ,'you know what I'm saying

Explanation: Check news daily and revisit the week's developments on Saturday to catch later updates.

## 10. Documentation rules

> every point that you have on that list put a quote that I said verbatim to begin .

> So almost like a quote that I said , and then it'll be like your explanation of that quote

> Because basically I want to make sure that if I didn't say it ,I don't want you to add it

> And I want everything that I said to be added

Explanation: Preserve all substantive owner requirements, begin each point with the owner's exact words, and explain without adding unapproved requirements. Where exact wording from earlier discussion is unavailable, do not invent quotations.

## 11. Alpaca News first

> Okay So the plan is to use Alpaca's news API , right ?Right

> I already know about the the amount of stocks you can pull , but I want to know how many pulls can it do for the news articles ?

Explanation: Prioritize Alpaca News using existing credentials and determine its news-specific request allowance separately from stock market-data limits.

## 12. Minimal API quota diagnostic and backfill protection

> and on the receipt , even though you spent a dollar , it still tell you from that $50 gift card that you still got 49 left

> But all you do at that point  is just buy one candy bar, right ? Like, you don't have to buy a thousand different candy bars

> uh - just to see what the balance is, right ? Because basically I'm worried about – right now there's active workflow for the back pool

Explanation: Use a minimal test request to inspect provider-reported quota, remaining allowance and reset information rather than exhausting the quota. Protect the active historical backfill from interference.

## 13. Combined API audit and database-backed limits

> Set that up for sure. If possible, do the same test all in one but for all the api keys that we use. This will give us a concrete pull request limit that’s in our personal database that can be added to astrs logic

Explanation: Run one combined diagnostic for existing API integrations where possible, record actual provider-reported limits in ASTR's private database, and use those verified limits in ASTR's collection logic. Do not substitute guesses for undisclosed limits.

Implementation status (not an additional requirement): The manual API quota diagnostic workflow has been created. The first attempted run stopped at the active-workflow safety check before making provider requests. No quota measurements were obtained. The workflow is configured to save a JSON report to Google Drive; database integration remains pending.
