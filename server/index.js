import { createApplication } from './app.js'

try {
  const application = await createApplication()
  const { server, config } = application
  server.listen(config.port, () => {
    console.log(`DouVoyage is listening on http://localhost:${server.address().port}`)
  })
  server.on('error', error => {
    console.error('DouVoyage could not open its port', error.code || error.name)
    process.exitCode = 1
    void application.close()
  })
  const stop = () => { void application.close() }
  process.once('SIGINT', stop)
  process.once('SIGTERM', stop)
} catch (error) {
  console.error('DouVoyage could not start', error.code || error.name)
  process.exitCode = 1
}
