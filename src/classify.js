/** Names that make a story about AI, whoever prints it. */
const AI_NAMES = /\b(OpenAI|Anthropic|DeepMind|xAI|Mistral|Hugging Face|DeepSeek|ChatGPT|GPT-?\d[\w.]*|Claude|Gemini|Gemma|Llama \d|Grok|Qwen|Copilot|Perplexity|Midjourney)\b/

/** [pattern, weight] pairs. A headline match counts double a summary match. */
const TOPICS = {
  ai: [[/\bAI\b|\bA\.I\.|artificial intelligence|machine learning|deep learning|neural network/i, 3], [/\b(LLMs?|chatbots?|generative|language models?|AGI|reasoning models?|AI agents?)\b/i, 3],
    [AI_NAMES, 3]],
  space: [[/\b(SpaceX|Starship|Starlink|Falcon (9|Heavy)|Blue Origin|Rocket Lab|NASA|ESA|Artemis)\b/, 4], [/\b(rockets?|satellites?|orbit(al|er)?|astronauts?|spacecraft|space station|lunar|moon|mars|asteroid|telescope|solar (flares?|system|storms?|eclipse|wind|probe))\b/i, 3]],
  ev: [[/(?<!Nikola )\bTesla\b(?! (coils?|valves?))/, 3], [/\b(Cybertruck|Cybercab|Optimus|Rivian|BYD|Waymo|Model [3SXY]|Robotaxis?)\b/i, 3], [/\b(EVs?|electric (cars?|vehicles?|trucks?|bus(es)?)|self-driving|humanoid robots?)\b/i, 3],
    [/\b(battery[- ](electric|swap\w*)|electric (tugs?|boats?|ferr(y|ies)|ships?|aircraft|locomotives?|SUVs?)|e-bikes?|driverless)\b/i, 3]],
  neuro: [[/\bNeuralink\b/, 6], [/\b(brain[- ](computer|machine)|brain (chips?|implants?)|neural implants?|BCIs?|neurotech\w*|neuroprosthe\w+)\b/i, 5]],
  energy: [[/\b(solar (cells?|panels?|farms?|power\w*|energy|modules?|plants?|generat\w+|projects?|roofs?)|photovoltaics?|perovskites?|PV)\b/i, 4], [/\b(Megapack|Powerwall|battery storage|energy storage|storage batteries|solid-state batter\w+|sodium-ion|lithium)\b/i, 4], [/\b(solar|wind (power|farms?|turbines?)|renewables?|fusion (reactor|power|energy|plant)s?|geothermal|nuclear (power|reactor|plant)s?)\b/i, 3], [/\b(batter(y|ies)(?![- ](electric|swap))|hydrogen|backup power)\b/i, 2]],
  grid: [[/\b(high-voltage|HVDC|transmission lines?|substations?|switchgear|transformers? (shortage|factory|plant)|power grid|electric(al|ity)? grid|microgrids?|electrical (industry|engineer\w*|equipment)|circuit breakers?)\b/i, 4], [/\b(utilit(y|ies)|grid|electricity|power (plants?|generators?|generation)|generation assets|interconnection|electrification)\b/i, 2]],
  chips: [[/\b(semiconductors?|transistors?|chipmak\w+|lithography|wafers?|microcontrollers?|FPGAs?|gallium nitride|silicon carbide|RISC-V|\d+(\.\d+)? ?nm)\b/i, 4], [/\b(SiC|GaN|IGBTs?|MOSFETs?)\b/, 4], [/\b(TSMC|ASML|Nvidia|NVIDIA|AMD|Intel|Qualcomm|Arm|Micron|DRAM|NAND|HBM|ICs?)\b/, 3], [/\b(chips?|chiplets?|fabs?|fabless|neuromorphic|PCBs?|diodes?|capacitors?|amplifiers?|antennas?|processors?|GPUs?|memory|electronics?|circuits?|sensors?|quantum comput\w+)\b/i, 2]]
}

const COMPANIES = {
  SpaceX: /\b(SpaceX|Starship|Falcon 9)\b/, Starlink: /\bStarlink\b/, Tesla: /(?<!Nikola )\bTesla\b(?! (coils?|valves?))/, Neuralink: /\bNeuralink\b/,
  OpenAI: /\b(OpenAI|ChatGPT|GPT-?\d)/, Anthropic: /\b(Anthropic|Claude)\b/, Google: /\b(Google|DeepMind|Gemini)\b/, Meta: /\b(Meta|Llama \d)\b/,
  xAI: /\b(xAI|Grok)\b/, Nvidia: /\bNvidia\b/i, NASA: /\bNASA\b/
}

const SUBJECTS = [...Object.values(TOPICS).flatMap(patterns => patterns.map(([pattern]) => pattern)), ...Object.values(COMPANIES), /\b(Elon|Musk|data cent(er|re)s?|Vandenberg|Cape Canaveral|Kennedy Space Center)\b/]
  .map(pattern => new RegExp(pattern.source, 'gi'))
/** The names and words in a text that only tell which company, product or field it is about, not what happened. */
export const subjectWordsIn = text => SUBJECTS.flatMap(pattern => text.match(pattern) ?? []).join(' ')

const MODEL = String.raw`\b(?:GPT-?\d[\w.]*|ChatGPT|Claude|Gemini|Gemma|Llama|Grok|Mistral|DeepSeek|Qwen|Kimi|Sora|Veo|Codex|Copilot|Midjourney|Stable Diffusion|Perplexity|(?:language|AI|reasoning|video|image|open|voice) models?|AI (?:assistant|agent|feature)s?)\b`
const LAUNCH = /\b(introduc(es?|ing)|(?<!\b(?:at|since|after) )launch(es|ed|ing)?|releas(es?|ed|ing)|unveil(s|ed|ing)?|debuts?|roll(s|ed|ing)? out|now available|(is|are) here|open[- ]sourc(es?|ed|ing)|new features?)\b/i
const MENTIONS_MODEL = new RegExp(MODEL)
/** "Gemini gets translation" is a launch; "Hebbia gets answers with Gemini" is not, so the model must come first. */
const MODEL_IMPROVES = new RegExp(String.raw`${MODEL}.{0,40}\b(?:gets?|adds?|upgrades?|updates?)\b`)
const STARTS_WITH_MODEL = /^(?!GPT[-‑][\d.]+ models\b)(?:(GPT|Claude|Gemini|Gemma|Llama|Grok|Qwen|DeepSeek|Mistral|Kimi|Sora|Veo)[-‑ ][\w. ]{0,14}\d|GPT[-‑]?\d)/
const NOT_A_RELEASE = /\b(sued?|sues|lawsuits?|court|probe|bans?|banned|investigat\w+)\b/i

const NOT_NEWS = [/\bgreen deals?\b/i, /\bsave (up to )?[$€£]\d/i, /\d+% (off|discount)\b/i, /\bsponsored\b/i, /\bbest\b.{0,40}\bdeals\b/i, /\b(coupon|promo code|giveaway)\b/i, /^(Ask|Tell|Show|Launch) HN\b/,
  /\([$€£][\d,.]+ off\)/i, /\bup to [$€£][\d,.]+ off\b/i, /\bflash sale\b/i, /[$€£][\d,.]+ (new |all-time |record )?low\b/i,
  // An outlet writing about its own work.
  /\bpodcast:/i, /^As it happened:/i, /\b(stories|scoops|videos) we['’]re\b/i, /\bour favou?rite\b/i, /\bguest blogs?\b/i, /\btop (\w+ )?videos\b/i]
/** Link collections mix news with personal essays and hobby projects, which are what this site is meant to spare the reader. */
const PERSONAL = /^(Why|How) (I|we|my)\b|^Why\b|\b(I|I['’](m|ve|d|ll)|[Mm]y)\b/

const strength = (patterns, text) => patterns.reduce((sum, [pattern, weight]) => sum + (pattern.test(text) ? weight : 0), 0)
const isRepost = (title, now) => Number(title.match(/\(((?:19|20)\d\d)\)\s*(?:\[\w+\])?$/)?.[1] ?? Infinity) < now.getUTCFullYear()

/** A lab's own blog names a model in the headline when it launches one; elsewhere only a bare name, such as "Qwen 4", means that. */
const isLaunch = (title, source) => {
  if (NOT_A_RELEASE.test(title)) return false
  // "Introducing OpenAI for Chile" is a partnership. Hugging Face greets each new open model with "Welcome".
  if (/^Introducing OpenAI for\b/.test(title)) return false
  if (/^Introducing\b/.test(title) || (source.fixed && /^Welcome (?!to\b)/.test(title)) || MODEL_IMPROVES.test(title)) return true
  if (LAUNCH.test(title) && (MENTIONS_MODEL.test(title) || (source.fixed && /\bmodels?\b/i.test(title)))) return true
  return STARTS_WITH_MODEL.test(title) && (source.fixed || title.split(/\s+/).length <= 4)
}

const subjectOf = (title, summary, source) => {
  if (source.fixed) return source.topic
  const ranked = Object.entries(TOPICS)
    .map(([topic, patterns]) => [topic, 2 * strength(patterns, title) + strength(patterns, summary) + (topic === source.topic ? 2 : 0)])
    .sort((a, b) => b[1] - a[1])
  const [best, score] = ranked[0]
  // The trade press mentions AI as a customer or a tool, so there it takes a named lab or model to outweigh the paper's own subject.
  const own = TOPICS[source.topic]
  if (best === 'ai' && own && best !== source.topic && !AI_NAMES.test(title) && strength(own, `${title} ${summary}`) > 0) return source.topic
  // A general source must name the subject plainly; one loose word such as "battery" is not enough.
  // A mixed source gets 2 for its own topic, so 3 means that at least one word places the story.
  return score >= (!source.topic ? 5 : source.mixed ? 3 : 1) ? best : null
}

/** Decides where a story belongs. Returns null for adverts, old reposts and anything off-topic. */
export const classify = ({ title, summary }, source, now = new Date()) => {
  if (NOT_NEWS.some(pattern => pattern.test(title)) || isRepost(title, now)) return null
  if ((source.via && PERSONAL.test(title)) || (source.skip && new RegExp(source.skip, 'i').test(title))) return null
  const subject = subjectOf(title, summary, source)
  if (!subject) return null
  const companies = Object.keys(COMPANIES).filter(name => COMPANIES[name].test(title))
  return { topic: subject === 'ai' && isLaunch(title, source) ? 'models' : subject, companies }
}
