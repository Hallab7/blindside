package football.blindside.android

import androidx.compose.material3.*
import androidx.compose.runtime.*
import org.json.JSONArray
import org.json.JSONObject

@Composable
fun TeamRoster(store: Notebook) {
    val team = store.space?.takeIf { it.optString("kind") == "team" }
    val teamId = team?.getString("id")
    var expanded by remember(teamId) { mutableStateOf(false) }
    var version by remember { mutableIntStateOf(0) }
    var offers by remember { mutableStateOf(emptyList<JSONObject>()) }
    var members by remember(teamId) { mutableStateOf(emptyList<JSONObject>()) }
    var email by remember(teamId) { mutableStateOf("") }
    var role by remember(teamId) { mutableStateOf("player") }
    var transfer by remember(teamId) { mutableStateOf<JSONObject?>(null) }
    val roster = "workspaces/$teamId/roster"

    fun change(path: String, input: JSONObject) {
        store.perform {
            store.write(path,input)
            email = ""
            store.refresh()
            version++
        }
    }
    OutlinedButton(onClick = { expanded = !expanded }) { Text("Team invitations and roster") }
    if (!expanded) return
    LaunchedEffect(teamId,version) {
        try {
            offers = JSONArray(store.api.request("team-offers",token=store.token)).objects()
            members = if (teamId == null) emptyList() else JSONArray(store.api.request(roster,token=store.token)).objects()
        } catch(e: Exception) { store.message = e.message.orEmpty() }
    }
    if (offers.isEmpty()) Text("No pending invitations.")
    for (offer in offers) {
        TextButton(onClick={change("team-offers/"+offer.getString("id")+"/accept",JSONObject())}) {
            Text("Join "+offer.getString("name")+" · "+offer.getString("role"))
        }
    }
    if (team == null) return
    val manager = team.getString("role") == "manager"
    for (member in members) {
        Text(member.getString("email"),style=MaterialTheme.typography.titleMedium)
        val fields = listOf("role","season","squad","position").map { member.optString(it) }
        val groups = member.getJSONArray("groups")
        Text((fields + List(groups.length()) { groups.getString(it) }).filter { it.isNotBlank() }.joinToString(" · "))
        if (manager && member.getString("id") != store.activeOwner) {
            TextButton(onClick={change(roster,JSONObject().put("action","remove").put("memberId",member.getString("id")))}) { Text("Remove member") }
            TextButton(onClick={transfer=member}) { Text("Transfer management") }
        }
    }
    if (manager) {
        OutlinedTextField(email,{email=it},label={Text("Teammate email")})
        for (choice in listOf("player","coach")) FilterChip(selected=role==choice,onClick={role=choice},label={Text(choice)})
        Button(enabled=email.isNotBlank() && !store.busy,onClick={
            change(roster,JSONObject().put("action","invite").put("email",email).put("role",role))
        }) { Text("Send team invitation") }
    } else TextButton(onClick={change(roster,JSONObject().put("action","leave"))}) { Text("Leave team") }
    transfer?.let { member ->
        AlertDialog(onDismissRequest={transfer=null},title={Text("Transfer team management?")},
            text={Text(member.getString("email")+" will manage this team.")},
            confirmButton={TextButton(onClick={
                transfer=null
                change(roster,JSONObject().put("action","transfer").put("memberId",member.getString("id")))
            }){Text("Transfer")}},dismissButton={TextButton(onClick={transfer=null}){Text("Cancel")}})
    }
}
