import { createApiServices, runtimeConfig } from './composition'
import { createApp } from './http/app'

const app = createApp(createApiServices(), { corsOrigin: runtimeConfig.corsOrigin })

app.listen(runtimeConfig.port, () => {
  console.log(`API rodando na porta ${runtimeConfig.port}`)
})
