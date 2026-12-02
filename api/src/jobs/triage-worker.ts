import { createTriageService, runtimeConfig } from '../composition'

const triage = createTriageService()
const interval = runtimeConfig.triageIntervalMs

async function loop() {
  try {
    await triage.runOnce()
  } catch (err) {
    console.log('erro no worker', err)
  }
  setTimeout(loop, interval)
}

console.log(`worker de triagem rodando a cada ${interval}ms`)
loop()
