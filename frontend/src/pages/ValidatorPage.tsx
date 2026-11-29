import { useState } from 'react'

interface TestResult {
  testId: string
  name: string
  description: string
  category: string
  status: 'PASS' | 'FAIL' | 'WARNING' | 'INCONCLUSIVE'
  expected: string
  actual: string
  evidence: string
}

interface SuiteResult {
  suiteId: string
  name: string
  description: string
  tests: TestResult[]
}

export default function ValidatorPage() {
  const [result, setResult] = useState<{
    targetUrl: string
    suites: SuiteResult[]
    summary: {
      total: number
      pass: number
      fail: number
      warning: number
      inconclusive: number
    }
  } | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const runValidation = async (e: React.FormEvent) => {
    e.preventDefault()
    setResult(null)
    setError(null)
    setLoading(true)

    try {
      const response = await fetch('/api/validation', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: 'https://example.com' }),
      })

      if (!response.ok) {
        throw new Error(`Validation failed: ${response.statusText}`)
      }

      const data = await response.json()
      setResult(data)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unknown error')
    } finally {
      setLoading(false)
    }
  }

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'PASS': return 'bg-green-900 text-green-400'
      case 'FAIL': return 'bg-red-900 text-red-400'
      case 'WARNING': return 'bg-yellow-900 text-yellow-400'
      default: return 'bg-gray-900 text-gray-400'
    }
  }

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'PASS': return '✓'
      case 'FAIL': return '✗'
      case 'WARNING': return '⚠'
      default: return 'ℹ'
    }
  }

  return (
    <div className="space-y-8">
      <h2 className="text-3xl font-bold text-[#7cb0ff]">Validator</h2>

      <div className="bg-[#16213e] rounded-lg p-6 border border-[#2d2d44]">
        <form onSubmit={runValidation} className="space-y-4">
          <div>
            <label htmlFor="url" className="block text-sm font-medium text-[#e0e0e0] mb-2">
              Agentic Website URL
            </label>
            <input
              type="url"
              id="url"
              defaultValue="https://example.com"
              className="w-full px-4 py-2 rounded-md bg-[#1a1a2e] border border-[#2d2d44] text-[#e0e0e0] focus:ring-2 focus:ring-[#7cb0ff] focus:border-transparent"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="px-6 py-2 bg-[#7cb0ff] text-[#1a1a2e] rounded-md font-semibold hover:bg-[#5297ff] disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {loading ? 'Running Validation...' : 'Run Validation'}
          </button>
        </form>

        {error && (
          <div className="mt-4 p-4 bg-[#7a1a1a] rounded-md">
            <p className="text-red-400">{error}</p>
          </div>
        )}
      </div>

      {result && (
        <div className="space-y-6">
          <div className="flex items-center justify-between">
            <h3 className="text-2xl font-semibold text-[#7cb0ff]">Results</h3>
            <div className="flex space-x-4">
              <div className="flex items-center space-x-2">
                <span className="w-4 h-4 bg-green-900 rounded"></span>
                <span className="text-[#b0b0c0]">{result.summary.pass} PASS</span>
              </div>
              <div className="flex items-center space-x-2">
                <span className="w-4 h-4 bg-red-900 rounded"></span>
                <span className="text-[#b0b0c0]">{result.summary.fail} FAIL</span>
              </div>
              <div className="flex items-center space-x-2">
                <span className="w-4 h-4 bg-yellow-900 rounded"></span>
                <span className="text-[#b0b0c0]">{result.summary.warning} WARNING</span>
              </div>
            </div>
          </div>

          {result.suites.map((suite) => (
            <div key={suite.suiteId} className="bg-[#16213e] rounded-lg p-6 border border-[#2d2d44]">
              <h4 className="text-xl font-medium text-[#7cb0ff] mb-4">{suite.name}</h4>
              <p className="text-[#b0b0c0] mb-4">{suite.description}</p>

              <div className="space-y-3">
                {suite.tests.map((test) => (
                  <div key={test.testId} className="p-4 bg-[#1a1a2e] rounded-md border border-[#2d2d44]">
                    <div className="flex items-start space-x-4">
                      <div className={`flex-shrink-0 w-8 h-8 rounded flex items-center justify-center font-bold ${getStatusColor(test.status)}`}>
                        {getStatusIcon(test.status)}
                      </div>
                      <div className="flex-1">
                        <div className="flex items-center justify-between mb-2">
                          <h5 className="text-[#e0e0e0] font-medium">{test.name}</h5>
                          <span className={`px-2 py-1 rounded text-xs ${getStatusColor(test.status)}`}>
                            {test.status}
                          </span>
                        </div>
                        <p className="text-[#b0b0c0] text-sm mb-2">{test.description}</p>
                        <div className="text-xs text-[#9090a0] space-y-1">
                          <p><strong>Expected:</strong> {test.expected}</p>
                          <p><strong>Actual:</strong> {test.actual}</p>
                          <p><strong>Evidence:</strong> {test.evidence}</p>
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}