{ "activeAlerts": 2, "currentWaitMinutes": 25, "reportsAnalyzed": 4, "patientsWaiting": 5 }


{ "id": 1, "name": "Ravi Kumar", "age": 54, "reportFlag": true, "riskLevel": "normal | watch | critical" }


{
  "reportId": 7,
  "patientId": 1,
  "mode": "mock",
  "summary": "3 of 8 values are outside the normal range.",
  "abnormalCount": 3,
  "results": [
    {
      "name": "Hemoglobin",
      "value": 10.2,
      "unit": "g/dL",
      "normalRange": "12.0 - 15.5",
      "status": "low",
      "explanation": "Hemoglobin carries oxygen in your blood. A low value can cause tiredness."
    }
  ],
  "disclaimer": "This is not medical advice. Please consult a doctor."
}

[{
  "patientId": 1, "name": "Ravi Kumar",
  "heartRate": 112, "spo2": 91, "systolic": 150, "diastolic": 95, "temperature": 37.8,
  "status": "normal | warning | critical",
  "timestamp": "2026-11-14T18:05:00Z"
}]
[{ "id": 3, "patientId": 1, "patientName": "Ravi Kumar", "metric": "spo2", "value": 91, "threshold": 94, "severity": "warning | critical", "acknowledged": false, "createdAt": "..." }]
{ "heartRate": { "min": 50, "max": 110 }, "spo2": { "min": 94 }, "systolic": { "max": 140 }, "temperature": { "max": 38.0 } }

{
  "averageConsultMinutes": 10,
  "currentWaitMinutes": 25,
  "entries": [{
    "id": 12, "patientId": 1, "patientName": "Ravi Kumar", "reason": "Chest pain",
    "priority": "normal | urgent | critical", "status": "waiting | in-consult | done",
    "position": 1, "estimatedWaitMinutes": 0
  }]
}


