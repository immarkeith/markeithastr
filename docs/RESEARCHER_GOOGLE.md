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

## 14. Verified API limits and permanent records

> You want an API limit enforcement system for ASTR where the limits come from verified testing- not editable settings.
>
> 1. Run an API limit test.
> ASTR tests the Alpaca API key.
> It determines the verified request limits.
> It saves the results in a permanent database record, including the provider, key identity, test date, and verified limits.

Explanation: Test the actual credential and persist the verified limits, provider, non-secret key identity and test date in a permanent database record.

## 15. Protected authorized limits

> 2. Establish the limits as protected values.
> Suppose the verified limit is 1,000 requests per day.
> ASTR records 1,000 as the authorized limit.
> Changing a setting or editing the code to 2,000 does not change the authorized limit.

Explanation: The verified record is the authority, not an editable configuration value. The numbers are illustrative, not measured Alpaca quotas.

## 16. Enforcement everywhere

> 3. Enforce the verified limit everywhere.
> Whenever ASTR attempts to change or use an API limit, it checks against the verified record.
> If someone changes 1,000 to 2,000, ASTR rejects the change.
> It produces an error explaining that the verified Alpaca limit is 1,000 requests per day.

Explanation: Every operation that uses or changes a limit must respect the verified record; reject an attempted increase and explain the applicable verified limit.

## 17. Updating limits through testing

> 4. Allow limits to be updated through testing.
> If Alpaca changes its API limits, you can run another test.
> ASTR records the new verified result.
> The newly verified limit becomes the authorized limit

Explanation: A new verified test can supersede the previous authorized limit, subject to the mandatory scheduling review below.

## 18. Provider or key changes, scheduling review and lower limits

> Three tweaks: first, switching providers or keys should trigger a hard stop until a new test verifies the new key’s limits. Second, a successful test must force a scheduling review. Not “we’re good to resume,” but “recalculate and confirm.” Third, if the verified limit comes back lower, like 500, ASTR should block operations that could exceed it and then tell you what scheduling changes might be needed.

Explanation: Stop affected API operations on provider or credential changes until the new credential is verified and the schedule is recalculated and confirmed. A lower verified limit must block operations that could exceed it and prompt scheduling review with possible adjustments. A successful test alone does not authorize resumption.

## 19. Preserve scheduling strategy and prevent drift

> Overall, ASTR should not just have a fixed “1000 requests/day” setting that you edit in code. Instead: run a test on the actual API key. Store what that key is really allowed to do. If it’s 1,000, great. If it’s 500, then ASTR must stop anything that could exceed 500, show an error (something like “this can’t be put in effect until you run another limit test and review the schedule for how pull requests are limited”), and wait for a new verification test before doing more. For scheduling: don’t automatically invent a new strategy. Keep the existing hourly distribution logic—like “spread across five hours”—as the baseline. Then, when a new provider is added, test first, recalulate from verified limits, and only resume once what you’re doing fits those limits. That way, the system expands predictably, rather than silently drifting into old assumptions.

Explanation: Preserve the existing hourly distribution strategy as the baseline; do not automatically invent a replacement. Block incompatible operations, explain why, require verification and schedule review, and resume only after the confirmed schedule fits the verified limits. The five-hour distribution and numerical quotas are examples, not newly established schedule settings or verified provider limits.

## 20. Full-market weekday collection and Saturday retention audit

> every day

> the researchers ,I mean ASTR pulls all the stocks and then Saturday is when it determines which stock qualifies and which information gets stored and saved permanently, or -maybe not permanently, but you know what I mean, like for the

> So then we get rid of five thousand and those get deleted , archived, whatever the word is .And um ... Um ...then the other five thousand is what actually gets saved and migrated to Google Drive on Saturday.

> These are all hypothetical numbers .So don't take none of these literal

Explanation: Collect available full-market 15-minute data each trading day without filtering it out before the weekly review. On Saturday, audit the week's data, determine which stocks and records qualify for longer-term retention, and migrate the qualifying records to Google Drive. The example of 2,000 stocks per day and retaining half illustrates the difference between temporary weekly collection and longer-term retention; neither count nor percentage is a fixed requirement. The intent is to increase temporary coverage without necessarily increasing long-term storage. Exact qualification rules and the disposition of nonqualifying data remain to be determined; verify temporary storage capacity before implementation. This records the owner's requirement, not an implemented workflow.

## 21. Saturday missing-stock audit before retention cleanup

> before- before it deletes , I want it to Uh .... Um ... do like an audit, kind of, and see what stocks it should have pulled ... And then if it didn\'t , then run it to see if it qualifies for any of the researchers . And then if it does, then pull the data . If not, then obviously you can just pretty much just forget about it .

Explanation: Before deleting any temporary weekly data, compare the expected full-market stock/session coverage with the data actually collected. Identify missed stocks or incomplete coverage; evaluate missed stocks against the qualification criteria of every applicable researcher using available evidence. Recover missing 15-minute data for stocks qualifying for at least one researcher; do not repull confirmed nonqualifiers. An unresolved qualification is not a confirmed nonqualification. Then retain and migrate qualifying data under the Saturday plan. This is a pending change, not current workflow behavior.
