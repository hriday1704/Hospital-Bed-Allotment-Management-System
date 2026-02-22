document.addEventListener("DOMContentLoaded", function () {
  // Enhanced auth check
  const token = localStorage.getItem('token');
  const isLoggedIn = localStorage.getItem('loggedIn') === 'true';
  
  // If not on login page and not logged in, redirect to login
  if (!window.location.pathname.includes('login.html') && (!token || !isLoggedIn)) {
      localStorage.removeItem('token');
      localStorage.removeItem('loggedIn');
      window.location.replace('login.html');
      return;
  }

  // --------------------------
  // Navigation Button Fixes
  // --------------------------
  // Get all sidebar list items
  const sidebarItems = document.querySelectorAll('.sidebar li');
  
  // Add click event listeners to each sidebar item
  sidebarItems.forEach(item => {
    item.addEventListener('click', function() {
      // Get the section to show from the onclick attribute
      const sectionId = this.getAttribute('onclick').match(/'([^']+)'/)[1];
      showSection(sectionId);
      
      // Update active state
      sidebarItems.forEach(i => i.classList.remove('active'));
      this.classList.add('active');
    });
  });

  // Function to switch sections
  window.showSection = function (sectionId) {
    document.querySelectorAll('.section').forEach(section => {
      section.classList.add('hidden');
    });
    document.getElementById(sectionId).classList.remove('hidden');
    return false;
  };

  // Function to animate numbers dynamically
  function animateNumbers(id, finalNumber) {
    let element = document.getElementById(id);
    let current = 0;
    let increment = Math.ceil(finalNumber / 50);

    function updateNumber() {
      if (current < finalNumber) {
        current += increment;
        element.innerText = current > finalNumber ? finalNumber : current;
        setTimeout(updateNumber, 30);
      } else {
        element.innerText = finalNumber;
      }
    }
    updateNumber();
  }

  // Constants
  const MAX_BEDS = 10;
  const POLLING_INTERVAL = 3000;
  
  // Global variables
  let allocatedBeds = [];
  let waitingQueue = [];
  let historyRecords = [];
  let patientIdMap = new Map();
  let totalPatientsProcessed = 0;

  // --------------------------
  // Polling Functionality
  // --------------------------

  async function fetchWithAuth(url, options = {}) {
    try {
      const response = await fetch(url, {
        ...options,
        headers: {
          'Authorization': `Bearer ${localStorage.getItem('token')}`,
          'Content-Type': 'application/json',
          ...options.headers
        }
      });
  
      const contentType = response.headers.get('content-type');
      if (!contentType || !contentType.includes('application/json')) {
        const text = await response.text();
        throw new Error(`Expected JSON but got: ${text.substring(0, 100)}`);
      }
  
      const data = await response.json();
      
      if (!response.ok) {
        throw new Error(data.message || 'API request failed');
      }
  
      return data;
      
    } catch (error) {
      console.error('API Error:', error);
      return { success: false, error: error.message };
    }
  }

  async function fetchLatestData() {
    try {
      const appointmentsResponse = await fetchWithAuth('/api/appointments');
      if (!appointmentsResponse.success) {
        throw new Error(appointmentsResponse.error);
      }

      const bedsResponse = await fetchWithAuth('/api/beds');
      if (bedsResponse.success && bedsResponse.data) {
        allocatedBeds = bedsResponse.data.beds || [];
        waitingQueue = bedsResponse.data.waiting || [];
        updateBedTable();
        updateWaitingQueue();
        updateAvailableBeds();
        updateTotalPatients();
      }

      const historyResponse = await fetchWithAuth('/api/history');
      if (historyResponse.success && historyResponse.data) {
        historyRecords = historyResponse.data || [];
        updateHistoryTable();
      }
    } catch (error) {
      console.error('Polling error:', error);
    }
  }

  function startPolling() {
    fetchLatestData();
    const pollingInterval = setInterval(fetchLatestData, POLLING_INTERVAL);
    window.addEventListener('beforeunload', () => {
      clearInterval(pollingInterval);
    });
  }

  // --------------------------
  // Unified History Section Logic
  // --------------------------

  function mergeHistoryRecord(newRecord) {
    let found = false;
    for (let i = 0; i < historyRecords.length; i++) {
      let rec = historyRecords[i];
      if (rec.patientId === newRecord.patientId && rec.patientName === newRecord.patientName) {
        if (newRecord.appointmentDate !== "N/A") {
          rec.age = newRecord.age;
          rec.gender = newRecord.gender;
          rec.appointmentDate = newRecord.appointmentDate;
          rec.appointmentTime = newRecord.appointmentTime;
        }
        if (newRecord.bedNumber !== "N/A") {
          rec.emergencyPriority = newRecord.emergencyPriority;
          rec.bedNumber = newRecord.bedNumber;
          rec.allotmentDate = newRecord.allotmentDate;
          rec.dischargeDate = newRecord.dischargeDate;
          rec.status = newRecord.status;
          rec.injuryType = newRecord.injuryType;
        }
        found = true;
        break;
      }
    }
    if (!found) {
      historyRecords.push(newRecord);
    }
    updateHistoryTable();
  }

  function updateHistoryTable() {
    const tableBody = document.getElementById("historyTableBody");
    if (!tableBody) return;
    
    tableBody.innerHTML = "";
    historyRecords.forEach(record => {
      const row = tableBody.insertRow();
      row.innerHTML = `<td>${record.patientId.includes("<span") ? record.patientId : record.patientId.replace("*", '<span style="color: red; font-weight: bold;">*</span>')}</td>
                       <td>${record.patientName}</td>
                       <td>${record.age || "N/A"}</td>
                       <td>${record.gender || "N/A"}</td>
                       <td>${record.appointmentDate || "N/A"}</td>
                       <td>${record.appointmentTime || "N/A"}</td>
                       <td>${record.emergencyPriority || "N/A"}</td>
                       <td>${record.bedNumber || "N/A"}</td>
                       <td>${record.injuryType || "N/A"}</td>
                       <td>${record.allotmentDate || "N/A"}</td>
                       <td>${record.dischargeDate || "N/A"}</td>
                       <td>${record.status || "N/A"}</td>`;
    });
  }

  function updateTotalPatients() {
    const totalPatients = (allocatedBeds?.length || 0) + (waitingQueue?.length || 0);
    const patientCountElement = document.getElementById("patientCount");
    if (patientCountElement) {
      animateNumbers("patientCount", totalPatients);
    }
  }

  function updateTotalAppointments() {
    const appointmentTableBody = document.getElementById("appointmentTableBody");
    const totalAppointments = appointmentTableBody ? appointmentTableBody.querySelectorAll("tr").length : 0;
    const appointmentCountElement = document.getElementById("appointmentCount");
    if (appointmentCountElement) {
      animateNumbers("appointmentCount", totalAppointments);
    }
  }

  function updateAvailableBeds() {
    const availableBeds = MAX_BEDS - (allocatedBeds?.length || 0);
    const bedCountElement = document.getElementById("bedCount");
    if (bedCountElement) {
      animateNumbers("bedCount", availableBeds);
    }
  }

  // Update stats on page load
  updateTotalPatients();
  updateTotalAppointments();
  updateAvailableBeds();

  // --------------------------
  // Appointment Section Logic
  // --------------------------

  function addAppointment(patientId, patientName, age, gender, appointmentDate, appointmentTime) {
    if (!patientId || !patientName || !age || !gender || !appointmentDate || !appointmentTime) {
      alert("Please fill out all fields!");
      return false;
    }

    if (patientIdMap.has(patientId)) {
      let existingData = patientIdMap.get(patientId);
      if (existingData.name !== patientName) {
        alert(`Error: Patient ID ${patientId} is already assigned to "${existingData.name}".`);
        return false;
      }
    } else {
      patientIdMap.set(patientId, { name: patientName, section: "appointment" });
    }

    let isAppointmentConflict = false;
    document.querySelectorAll("#appointmentTableBody tr").forEach(row => {
      const existingDate = row.cells[4].innerText;
      const existingTime = row.cells[5].innerText;
      if (existingDate === appointmentDate && existingTime === appointmentTime) {
        isAppointmentConflict = true;
      }
    });

    if (isAppointmentConflict) {
      alert("An appointment already exists at the same date and time. Please choose a different time.");
      return false;
    }

    const table = document.getElementById("appointmentTableBody");
    if (!table) return false;
    
    const newRow = table.insertRow();
    newRow.innerHTML = `<td>${patientId}</td>
                        <td>${patientName}</td>
                        <td>${age}</td>
                        <td>${gender}</td>
                        <td>${appointmentDate}</td>
                        <td>${appointmentTime}</td>
                        <td><button class="clearAppointment">Clear</button></td>`;

    updateTotalAppointments();
    
    return true;
  }

  const appointmentForm = document.getElementById("appointmentForm");
  if (appointmentForm) {
    appointmentForm.addEventListener("submit", function (event) {
      event.preventDefault();

      const patientId = document.getElementById("patientId")?.value.trim();
      const patientName = document.getElementById("patientName")?.value.trim().toLowerCase();
      const age = document.getElementById("age")?.value.trim();
      const gender = document.getElementById("gender")?.value.trim();
      const date = document.getElementById("appointmentDate")?.value;
      const time = document.getElementById("appointmentTime")?.value;

      if (!patientId || !patientName || !age || !gender || !date || !time) {
        alert("Please fill out all fields!");
        return false;
      }

      if (addAppointment(patientId, patientName, age, gender, date, time)) {
        this.reset();
      }
      
      return false;
    });
  }

  // --------------------------
  // Bed Allotment Section Logic
  // --------------------------

  function assignBed(patientId, patientName, emergencyPriority, injuryType, allotmentDate, hasAppointment) {
    const displayPatientId = !hasAppointment ? `${patientId}*` : patientId;
    totalPatientsProcessed++;

    if (allocatedBeds.length < MAX_BEDS) {
        let bedNumber;
        for (let i = 1; i <= MAX_BEDS; i++) {
            if (!allocatedBeds.some(bed => bed.bedNumber === i)) {
                bedNumber = i;
                break;
            }
        }

        if (!bedNumber) {
            console.error('No available bed found despite length check');
            return false;
        }

        const newBed = {
            bedNumber,
            patientId: displayPatientId,
            originalPatientId: patientId,
            patientName,
            emergencyPriority,
            injuryType,
            allotmentDate,
            hasAppointment,
            status: 'Occupied'
        };

        allocatedBeds.push(newBed);
        allocatedBeds.sort((a, b) => a.bedNumber - b.bedNumber);

        updateBedTable();
        updateTotalPatients();
        updateAvailableBeds();
        
        alert(`Patient ${patientName} has been assigned to bed ${bedNumber}.`);
        return true;
    } else {
        if (emergencyPriority === "High") {
            let lowestPriorityPatients = allocatedBeds.filter(bed => bed.emergencyPriority === "Low");

            if (lowestPriorityPatients.length === 0) {
                lowestPriorityPatients = allocatedBeds.filter(bed => bed.emergencyPriority === "Medium");
            }

            if (lowestPriorityPatients.length > 0) {
                const lowestPriorityPatient = lowestPriorityPatients[lowestPriorityPatients.length - 1];

                waitingQueue.unshift({
                    patientId: lowestPriorityPatient.originalPatientId,
                    patientName: lowestPriorityPatient.patientName,
                    emergencyPriority: lowestPriorityPatient.emergencyPriority,
                    injuryType: lowestPriorityPatient.injuryType,
                    allotmentDate: lowestPriorityPatient.allotmentDate,
                    hasAppointment: lowestPriorityPatient.hasAppointment,
                    isDisplaced: true
                });

                const bedNumber = lowestPriorityPatient.bedNumber;
                allocatedBeds = allocatedBeds.filter(bed => bed.bedNumber !== bedNumber);

                allocatedBeds.push({
                    bedNumber,
                    patientId: displayPatientId,
                    originalPatientId: patientId,
                    patientName,
                    emergencyPriority,
                    injuryType,
                    allotmentDate,
                    hasAppointment
                });

                allocatedBeds.sort((a, b) => a.bedNumber - b.bedNumber);

                alert(`High-priority patient ${patientName} assigned to bed ${bedNumber}. ${lowestPriorityPatient.patientName} (${lowestPriorityPatient.emergencyPriority}-priority) moved to waiting queue.`);

                updateTotalPatients();
                updateBedTable();
                updateWaitingQueue();
                updateAvailableBeds();
                
                return true;
            } else {
                waitingQueue.push({
                    patientId,
                    patientName,
                    emergencyPriority,
                    injuryType,
                    allotmentDate,
                    hasAppointment
                });

                alert(`All beds are occupied by high-priority patients. ${patientName} added to waiting queue.`);
                
                updateTotalPatients();
                updateWaitingQueue();
                
                return false;
            }
        } else {
            waitingQueue.push({
                patientId,
                patientName,
                emergencyPriority,
                injuryType,
                allotmentDate,
                hasAppointment
            });

            alert(`Beds are full. ${patientName} added to the waiting queue.`);
            
            updateTotalPatients();
            updateWaitingQueue();
            
            return false;
        }
    }
  }

  function freeBed(bedNumber) {
    bedNumber = parseInt(bedNumber);
    allocatedBeds = allocatedBeds.filter(bed => bed.bedNumber !== bedNumber);
    
    if (waitingQueue.length > 0) {
      let nextPatientIndex = -1;
      
      for (let i = 0; i < waitingQueue.length; i++) {
        if (waitingQueue[i].isDisplaced) {
          nextPatientIndex = i;
          break;
        }
      }
      
      if (nextPatientIndex === -1) {
        const priorityOrder = { "High": 0, "Medium": 1, "Low": 2 };
        let highestPriority = 3;
        
        for (let i = 0; i < waitingQueue.length; i++) {
          const priority = priorityOrder[waitingQueue[i].emergencyPriority];
          if (priority < highestPriority) {
            highestPriority = priority;
            nextPatientIndex = i;
          }
        }
      }
      
      if (nextPatientIndex !== -1) {
        const nextPatient = waitingQueue[nextPatientIndex];
        waitingQueue.splice(nextPatientIndex, 1);
        
        if (nextPatient.emergencyPriority === "High" && allocatedBeds.length >= MAX_BEDS) {
          let lowestPriorityPatients = allocatedBeds.filter(bed => bed.emergencyPriority === "Low");
          if (lowestPriorityPatients.length === 0) {
            lowestPriorityPatients = allocatedBeds.filter(bed => bed.emergencyPriority === "Medium");
          }
          
          if (lowestPriorityPatients.length > 0) {
            const lowestPriorityPatient = lowestPriorityPatients[lowestPriorityPatients.length - 1];
            
            waitingQueue.push({ 
              patientId: lowestPriorityPatient.originalPatientId, 
              patientName: lowestPriorityPatient.patientName, 
              emergencyPriority: lowestPriorityPatient.emergencyPriority, 
              injuryType: lowestPriorityPatient.injuryType, 
              allotmentDate: lowestPriorityPatient.allotmentDate,
              hasAppointment: lowestPriorityPatient.hasAppointment,
              isDisplaced: true
            });
            
            const displacedBedNumber = lowestPriorityPatient.bedNumber;
            allocatedBeds = allocatedBeds.filter(bed => bed.bedNumber !== displacedBedNumber);
            bedNumber = displacedBedNumber;
            
            alert(`High-priority waiting patient assigned to bed ${bedNumber}. ${lowestPriorityPatient.emergencyPriority}-priority patient moved to waiting queue.`);
          }
        }
        
        const displayPatientId = !nextPatient.hasAppointment ? `${nextPatient.patientId}*` : nextPatient.patientId;
        
        allocatedBeds.push({
          bedNumber: bedNumber,
          patientId: displayPatientId,
          originalPatientId: nextPatient.patientId,
          patientName: nextPatient.patientName,
          emergencyPriority: nextPatient.emergencyPriority,
          injuryType: nextPatient.injuryType,
          allotmentDate: nextPatient.allotmentDate,
          hasAppointment: nextPatient.hasAppointment
        });
        
        allocatedBeds.sort((a, b) => a.bedNumber - b.bedNumber);
        
        alert(`Bed ${bedNumber} assigned to waiting patient: ${nextPatient.patientName}`);
      }
    }
    
    updateTotalPatients();
    updateBedTable();
    updateWaitingQueue();
    updateAvailableBeds();
  }

  function updateBedTable() {
    const tableBody = document.getElementById("bedTableBody");
    if (!tableBody) return;
    
    const currentRows = [];
    document.querySelectorAll("#bedTableBody tr").forEach(row => {
      currentRows.push({
        patientId: row.cells[0].innerText,
        patientName: row.cells[1].innerText,
        bedNumber: parseInt(row.cells[3].innerText)
      });
    });
    
    tableBody.innerHTML = "";
    
    allocatedBeds.forEach(bed => {
      const row = tableBody.insertRow();
      
      const isNewOrMoved = !currentRows.some(cr => 
        cr.patientId === bed.patientId && 
        cr.patientName === bed.patientName && 
        cr.bedNumber === bed.bedNumber
      );
      
      if (isNewOrMoved) {
        row.classList.add("bed-row-animation");
        setTimeout(() => {
          row.classList.remove("bed-row-animation");
        }, 1000);
      }
      
      const displayPatientId = bed.patientId.includes("*") ? 
        `${bed.originalPatientId}<span style="color: red; font-weight: bold;">*</span>` : 
        bed.patientId;
      
      row.innerHTML = `<td>${displayPatientId}</td>
                      <td>${bed.patientName}</td>
                      <td>${bed.emergencyPriority}</td>
                      <td>${bed.bedNumber}</td>
                      <td>${bed.injuryType}</td>
                      <td>${bed.allotmentDate}</td>
                      <td class="dischargeDateCell"></td>
                      <td>Allotted</td>
                      <td><button class="updateDischarge">Update Discharge Date</button>
                          <button class="clearRow">Clear</button></td>`;
    });
    
    updateAvailableBeds();
  }

  function updateWaitingQueue() {
    const tableBody = document.getElementById("waitingQueueBody");
    if (!tableBody) return;
    
    tableBody.innerHTML = "";
    
    waitingQueue.forEach(patient => {
      const row = tableBody.insertRow();
      
      const patientIdDisplay = patient.isDisplaced ? 
        `${patient.patientId}<span style="color: orange;">*</span>` : 
        patient.patientId;
      
      row.innerHTML = `<td>${patientIdDisplay}</td>
                       <td>${patient.patientName}</td>
                       <td>${patient.emergencyPriority}</td>
                       <td>${patient.injuryType}</td>
                       <td>${patient.allotmentDate}</td>`;
    });
    
    updateAvailableBeds();
  }

  // --------------------------
  // Button Event Handlers
  // --------------------------

  document.addEventListener("click", function(event) {
    // Handle clear appointment button
    if (event.target && event.target.classList.contains("clearAppointment")) {
      const row = event.target.closest("tr");
      if (!row) return;
      
      const patientId = row.cells[0].innerText;
      
      if (confirm("Are you sure you want to clear this appointment row?")) {
        const record = {
          patientId: row.cells[0].innerText,
          patientName: row.cells[1].innerText,
          age: row.cells[2].innerText,
          gender: row.cells[3].innerText,
          appointmentDate: row.cells[4].innerText,
          appointmentTime: row.cells[5].innerText,
          emergencyPriority: "N/A",
          bedNumber: "N/A",
          allotmentDate: "N/A",
          dischargeDate: "N/A",
          status: "Appointment Only",
          injuryType: "N/A"
        };
        mergeHistoryRecord(record);
        row.remove();

        updateTotalAppointments();

        let stillExistsInAppointment = false;
        document.querySelectorAll("#appointmentTableBody tr").forEach(row => {
          if (row.cells[0].innerText === patientId) {
            stillExistsInAppointment = true;
          }
        });

        let existsInBed = false;
        document.querySelectorAll("#bedTableBody tr").forEach(row => {
          if (row.cells[0].innerText.replace(/<[^>]+>/g, "").replace("*", "") === patientId) {
            existsInBed = true;
          }
        });

        if (!stillExistsInAppointment && !existsInBed) {
          patientIdMap.delete(patientId);
        }
      }
    }
    
    // Handle bed table buttons
    if (event.target.closest("#bedTableBody")) {
      const target = event.target;
      
      if (target.classList.contains("updateDischarge")) {
        const row = target.closest("tr");
        if (!row) return;
        
        const dateInput = document.createElement("input");
        dateInput.type = "date";
        const allotmentDate = row.cells[5].innerText;

        if (allotmentDate) {
          dateInput.min = allotmentDate;
        }

        const saveButton = document.createElement("button");
        saveButton.textContent = "Save";

        const actionCell = row.cells[8];
        actionCell.innerHTML = "";
        actionCell.appendChild(dateInput);
        actionCell.appendChild(saveButton);

        saveButton.addEventListener("click", function() {
          if (!dateInput.value) {
            alert("Please select a discharge date.");
            return;
          }

          const selectedDate = new Date(dateInput.value);
          const allotment = new Date(allotmentDate);

          if (selectedDate < allotment) {
            alert("Discharge date cannot be before the allotment date.");
            return;
          }

          row.querySelector(".dischargeDateCell").textContent = dateInput.value;
          
          actionCell.innerHTML = `<button class="updateDischarge">Update Discharge Date</button>
                                 <button class="clearRow">Clear</button>`;
        });
      } 
      else if (target.classList.contains("clearRow")) {
        const row = target.closest("tr");
        if (!row) return;
        
        if (!row.cells[6].innerText) {
          alert("You cannot clear this row without discharging the patient first.");
          return;
        }

        if (confirm("Are you sure you want to clear this bed allotment row?")) {
          const bedNumber = parseInt(row.cells[3].innerText);
          const patientIdWithPossibleStar = row.cells[0].innerText;
          const patientId = patientIdWithPossibleStar.replace(/<[^>]+>/g, "").replace("*", "");
          
          const record = {
            patientId: patientIdWithPossibleStar,
            patientName: row.cells[1].innerText,
            age: "N/A",
            gender: "N/A",
            appointmentDate: "N/A",
            appointmentTime: "N/A",
            emergencyPriority: row.cells[2].innerText,
            bedNumber: bedNumber,
            allotmentDate: row.cells[5].innerText,
            dischargeDate: row.cells[6].innerText || "N/A",
            status: "Discharged",
            injuryType: row.cells[4].innerText
          };
          mergeHistoryRecord(record);
          
          let existsInAppointment = false;
          document.querySelectorAll("#appointmentTableBody tr").forEach(row => {
            if (row.cells[0].innerText === patientId) {
              existsInAppointment = true;
            }
          });
          
          if (!existsInAppointment) {
            patientIdMap.delete(patientId);
          }
          
          freeBed(bedNumber);
        }
      }
    }
    
    // Handle download CSV button
    if (event.target && event.target.id === "downloadCSVButton") {
      event.preventDefault();

      let csvContent = "data:text/csv;charset=utf-8,";
      const headers = ["Patient ID", "Patient Name", "Age", "Gender", "Appointment Date", "Appointment Time", "Emergency Priority", "Bed Number", "Injury Type", "Allotment Date", "Discharge Date", "Status"];
      csvContent += headers.join(",") + "\n";

      historyRecords.forEach(record => {
        const cleanPatientId = record.patientId.replace(/<[^>]+>/g, "");
        
        const row = [
          cleanPatientId,
          record.patientName || "N/A",
          record.age || "N/A",
          record.gender || "N/A",
          record.appointmentDate || "N/A",
          record.appointmentTime || "N/A",
          record.emergencyPriority || "N/A",
          record.bedNumber || "N/A",
          record.injuryType || "N/A",
          record.allotmentDate || "N/A",
          record.dischargeDate || "N/A",
          record.status || "N/A"
        ];
        csvContent += row.join(",") + "\n";
      });

      const encodedUri = encodeURI(csvContent);
      const link = document.createElement("a");
      link.setAttribute("href", encodedUri);
      link.setAttribute("download", "patient_history.csv");
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    }
    
    // Handle logout button
    if (event.target && event.target.id === "logoutButton") {
      event.preventDefault();
      
      if (confirm("Are you sure you want to logout?")) {
        localStorage.removeItem("loggedIn");
        window.location.href = "login.html";
      }
    }
  });

  const bedForm = document.getElementById("bedForm");
  if (bedForm) {
    bedForm.addEventListener("submit", function (event) {
      event.preventDefault();

      const patientId = document.getElementById("bedPatientId")?.value.trim();
      const patientName = document.getElementById("bedPatientName")?.value.trim();
      const emergencyPriority = document.getElementById("emergencyPriority")?.value;
      const injuryType = document.getElementById("injuryType")?.value;
      const allotmentDate = document.getElementById("allotmentDate")?.value;

      if (!patientId || !patientName || !allotmentDate || !injuryType) {
        alert("Please fill out all fields!");
        return false;
      }

      if (patientIdMap.has(patientId)) {
        let existingData = patientIdMap.get(patientId);
        if (existingData.name !== patientName) {
          alert(`Error: Patient ID ${patientId} is already assigned to "${existingData.name}".`);
          return false;
        }
      } else {
        patientIdMap.set(patientId, { name: patientName, section: "bed" });
      }

      let isPatientAlreadyAllotted = false;
      document.querySelectorAll("#bedTableBody tr").forEach(row => {
        const existingPatientId = row.cells[0].innerText.replace(/<[^>]+>/g, "").replace("*", "");
        if (existingPatientId === patientId) {
          isPatientAlreadyAllotted = true;
        }
      });

      if (isPatientAlreadyAllotted) {
        alert("This patient is already allotted a bed. Please clear the existing record first.");
        return false;
      }

      let hasAppointment = false;
      document.querySelectorAll("#appointmentTableBody tr").forEach(row => {
        const appointmentPatientId = row.cells[0].innerText;
        if (appointmentPatientId === patientId) {
          hasAppointment = true;
        }
      });

      const assigned = assignBed(patientId, patientName, emergencyPriority, injuryType, allotmentDate, hasAppointment);
      
      if (assigned) {
        this.reset();
      }
      
      return false;
    });
  }

  // Initialize the dashboard as default view
  showSection('dashboard');
  
  // Set dashboard as active
  document.querySelector('.sidebar li[onclick*="dashboard"]').classList.add('active');
  
  // Start polling for real-time updates
  startPolling();
});